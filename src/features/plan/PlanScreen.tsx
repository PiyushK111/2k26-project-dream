import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { useDbQuery } from '@/db/useDbQuery';
import { useToday } from '@/features/today/useToday';
import { monthName, yearOf } from '@/lib/dates';
import { spacing, useTheme } from '@/theme';

import { getPlan, type PlanGoal, type PlanMilestone } from './repo';
import type { Action } from './types';

/** How many years ahead the plan can reach, counting this year. */
export const PLAN_YEARS = 4;

interface Props {
  onStartWizard: () => void;
  onEditVision: () => void;
  /** id null = new goal in the given year. */
  onGoal: (id: string | null, year: number) => void;
  /** id null = new milestone under the given goal. */
  onMilestone: (id: string | null, goalId: string) => void;
  /** id null = new action, under the milestone if one is given. */
  onAction: (id: string | null, milestoneId: string | null) => void;
}

export function PlanScreen({ onStartWizard, onEditVision, onGoal, onMilestone, onAction }: Props) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const thisYear = yearOf(useToday());
  const [year, setYear] = useState(thisYear);
  const { data: plan } = useDbQuery(`plan:${year}`, (db) => getPlan(db, year));

  if (!plan) return <Screen>{null}</Screen>;

  const years = Array.from({ length: PLAN_YEARS }, (_, index) => thisYear + index);

  if (!plan.vision && plan.goals.length === 0 && plan.standalone.length === 0 && year === thisYear) {
    return (
      <Screen>
        <AppText variant="title">{t('plan.introTitle')}</AppText>
        <AppText>{t('plan.introBody')}</AppText>
        <Button label={t('plan.start')} onPress={onStartWizard} testID="plan-start" />
      </Screen>
    );
  }

  const actionLine = (action: Action) => (
    <View key={action.id} style={{ gap: spacing.xs }}>
      <AppText>{action.title}</AppText>
      <AppText variant="caption" tone="muted">
        {[
          action.repeatRule ? t(`plan.repeat.${action.repeatRule.type}`) : null,
          action.durationMin !== null ? t('today.minutes', { count: action.durationMin }) : null,
        ]
          .filter((part): part is string => part !== null)
          .join(' · ')}
      </AppText>
      <Button
        variant="quiet"
        label={t('common.edit')}
        accessibilityLabel={`${t('common.edit')}: ${action.title}`}
        onPress={() => onAction(action.id, action.milestoneId)}
        testID={`edit-action-${action.id}`}
      />
    </View>
  );

  const milestoneBlock = (milestone: PlanMilestone) => (
    <View key={milestone.id} style={{ gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.sm }}>
      <AppText variant="caption" tone="muted">
        {monthName(milestone.month, i18n.language)}
      </AppText>
      <AppText variant="bodyStrong">{milestone.title}</AppText>
      {milestone.targetValue !== null ? (
        <AppText variant="caption" tone="muted">
          {t('plan.milestoneTarget', { target: milestone.targetValue, unit: milestone.unit ?? '' }).trim()}
        </AppText>
      ) : null}
      <AppText variant="caption" tone="muted">
        {t('plan.actionCompletions', { count: milestone.done })}
      </AppText>
      {milestone.actions.map(actionLine)}
      <Button
        variant="quiet"
        label={t('today.addAction')}
        onPress={() => onAction(null, milestone.id)}
        testID={`add-action-${milestone.id}`}
      />
      <Button
        variant="quiet"
        label={`${t('common.edit')}: ${milestone.title}`}
        onPress={() => onMilestone(milestone.id, milestone.yearGoalId)}
        testID={`edit-milestone-${milestone.id}`}
      />
    </View>
  );

  const goalCard = (goal: PlanGoal) => (
    <Card key={goal.id} testID={`goal-${goal.id}`}>
      <AppText variant="heading">{goal.title}</AppText>
      <AppText variant="caption" tone="muted">
        {t(`plan.status.${goal.status}`)}
        {goal.lifeArea ? ` · ${t(`plan.areas.${goal.lifeArea}`)}` : ''}
      </AppText>
      {goal.why ? <AppText>{t('plan.why', { why: goal.why })}</AppText> : null}
      {goal.successCriteria ? <AppText>{t('plan.success', { success: goal.successCriteria })}</AppText> : null}
      {goal.milestones.map(milestoneBlock)}
      <Button variant="secondary" label={t('plan.addMilestone')} onPress={() => onMilestone(null, goal.id)} testID={`add-milestone-${goal.id}`} />
      <Button
        variant="quiet"
        label={`${t('common.edit')}: ${goal.title}`}
        onPress={() => onGoal(goal.id, goal.year)}
        testID={`edit-goal-${goal.id}`}
      />
    </Card>
  );

  return (
    <Screen>
      <View style={{ gap: spacing.sm }}>
        <AppText variant="heading">{t('plan.visionHeading')}</AppText>
        {plan.vision ? (
          <>
            <AppText>{plan.vision.statement}</AppText>
            {plan.vision.lifeAreas.length > 0 ? (
              <AppText variant="caption" tone="muted">
                {plan.vision.lifeAreas.map((area) => t(`plan.areas.${area}`)).join(' · ')}
              </AppText>
            ) : null}
          </>
        ) : (
          <AppText tone="muted">{t('plan.noVision')}</AppText>
        )}
        <Button variant="quiet" label={`${t('common.edit')}: ${t('plan.visionHeading')}`} onPress={onEditVision} testID="edit-vision" />
      </View>

      <View style={{ gap: spacing.md }}>
        <ChoiceChips
          label={t('plan.yearLabel')}
          options={years.map((value) => ({ value: String(value), label: String(value) }))}
          value={String(year)}
          onChange={(value) => setYear(Number(value))}
        />
        <AppText variant="heading">{t('plan.goalsHeading', { year })}</AppText>
        {plan.goals.length === 0 ? <AppText tone="muted">{t('plan.noGoals', { year })}</AppText> : null}
        {plan.goals.map(goalCard)}
        <Button label={t('plan.addGoal')} onPress={() => onGoal(null, year)} testID="add-goal" />
      </View>

      <View style={{ gap: spacing.md }}>
        <AppText variant="heading">{t('plan.standaloneHeading')}</AppText>
        <AppText variant="caption" tone="muted">
          {t('plan.standaloneBody')}
        </AppText>
        {plan.standalone.map(actionLine)}
        <Button variant="secondary" label={t('today.addAction')} onPress={() => onAction(null, null)} testID="add-standalone" />
      </View>
    </Screen>
  );
}
