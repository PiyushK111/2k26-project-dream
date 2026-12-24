import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceChips } from '@/components/ChoiceChips';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAccount } from '@/features/account/store';
import { useLanguage } from '@/lib/i18n/useLanguage';
import { spacing, useTheme } from '@/theme';

import { circlesApi, type CirclesHome } from './api';
import { AVATARS, AVATAR_KEYS, avatarOf, randomNickname, useNickname, type AvatarKey } from './names';

const KNOWN = ['full', 'closed', 'too_many', 'nickname_taken', 'removed', 'already_open'] as const;

/** Turns the server's short reason into words. */
export function useCirclesProblem(): (error: Error | null) => string | null {
  const { t } = useTranslation();
  return (error) => {
    if (!error) return null;
    const reason = KNOWN.find((item) => item === error.message);
    return t(`circles.problem.${reason ?? 'other'}`);
  };
}

interface Props {
  onSignIn: () => void;
  onOpen: (circleId: string) => void;
}

export function CirclesScreen({ onSignIn, onOpen }: Props) {
  const { t } = useTranslation();
  const userId = useAccount((state) => state.userId);
  const { data, isError, refetch } = useQuery({ queryKey: ['circles', userId], queryFn: circlesApi.home, enabled: userId !== null });

  return (
    <Screen>
      <AppText variant="title">{t('tabs.circles')}</AppText>
      <AppText>{t('circles.about')}</AppText>
      {userId === null ? (
        <>
          <AppText>{t('circles.signInFirst')}</AppText>
          <Button label={t('circles.signIn')} onPress={onSignIn} testID="circles-sign-in" />
        </>
      ) : isError ? (
        <>
          <AppText variant="bodyStrong">{t('circles.problem.other')}</AppText>
          <Button variant="secondary" label={t('circles.tryAgain')} onPress={() => void refetch()} />
        </>
      ) : !data ? null : !data.profile ? (
        <Setup />
      ) : data.profile.status === 'suspended' || data.profile.status === 'removed' ? (
        <Standing profile={data.profile} />
      ) : (
        <Circles home={data} onOpen={onOpen} />
      )}
    </Screen>
  );
}

function Setup() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const nameOf = useNickname();
  const problemOf = useCirclesProblem();
  const client = useQueryClient();
  const [nickname, setNickname] = useState(randomNickname);
  const [avatar, setAvatar] = useState<AvatarKey>('leaf');
  const [adult, setAdult] = useState(false);
  const [rules, setRules] = useState(false);
  const save = useMutation({ mutationFn: () => circlesApi.saveProfile(nickname, avatar), onSuccess: () => client.invalidateQueries({ queryKey: ['circles'] }) });

  const agree = (label: string, value: boolean, change: (on: boolean) => void, testID: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 }}>
      <AppText style={{ flex: 1 }}>{label}</AppText>
      <Switch accessibilityLabel={label} value={value} onValueChange={change} trackColor={{ true: colors.primary, false: colors.textMuted }} testID={testID} />
    </View>
  );

  return (
    <>
      <Card>
        <AppText variant="heading">{t('circles.nameTitle')}</AppText>
        <AppText variant="bodyStrong" testID="nickname">
          {avatarOf(avatar)} {nameOf(nickname)}
        </AppText>
        <AppText tone="muted">{t('circles.nameBody')}</AppText>
        <Button variant="secondary" label={t('circles.anotherName')} onPress={() => setNickname(randomNickname())} testID="another-name" />
        <ChoiceChips label={t('circles.picture')} options={AVATAR_KEYS.map((value) => ({ value, label: `${AVATARS[value]} ${t(`circles.avatars.${value}`)}` }))} value={avatar} onChange={setAvatar} />
      </Card>
      <Card>
        <AppText variant="heading">{t('circles.rulesTitle')}</AppText>
        {(['kind', 'story', 'contact', 'advice', 'seen', 'live', 'therapy'] as const).map((rule) => (
          <AppText key={rule}>• {t(`circles.rules.${rule}`)}</AppText>
        ))}
      </Card>
      {agree(t('circles.adult'), adult, setAdult, 'agree-adult')}
      {agree(t('circles.agree'), rules, setRules, 'agree-rules')}
      {save.error ? <AppText variant="bodyStrong">{problemOf(save.error)}</AppText> : null}
      <Button label={t('common.continue')} onPress={() => save.mutate()} disabled={!adult || !rules || save.isPending} testID="circles-start" />
    </>
  );
}

function Standing({ profile }: { profile: NonNullable<CirclesHome['profile']> }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const problemOf = useCirclesProblem();
  const client = useQueryClient();
  const [body, setBody] = useState('');
  const appeal = useMutation({ mutationFn: () => circlesApi.appeal(body.trim()), onSuccess: () => client.invalidateQueries({ queryKey: ['circles'] }) });
  return (
    <Card>
      <AppText variant="heading">{t(`circles.standing.${profile.status === 'removed' ? 'removed' : 'suspended'}`)}</AppText>
      {profile.until ? (
        <AppText>{t('circles.standing.until', { date: new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, { dateStyle: 'long', timeStyle: 'short' }).format(new Date(profile.until)) })}</AppText>
      ) : null}
      {profile.appeal_open ? (
        <AppText>{t('circles.standing.appealOpen')}</AppText>
      ) : (
        <>
          <TextField label={t('circles.standing.appeal')} hint={t('circles.standing.appealHint')} value={body} onChangeText={setBody} multiline maxLength={1000} testID="appeal-body" />
          <Button label={t('circles.standing.send')} onPress={() => appeal.mutate()} disabled={!body.trim() || appeal.isPending} testID="appeal-send" />
        </>
      )}
      {appeal.error ? <AppText variant="bodyStrong">{problemOf(appeal.error)}</AppText> : null}
    </Card>
  );
}

function Circles({ home, onOpen }: { home: CirclesHome; onOpen: (id: string) => void }) {
  const { t } = useTranslation();
  const nameOf = useNickname();
  const problemOf = useCirclesProblem();
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['circles'] });
  const join = useMutation({ mutationFn: circlesApi.join, onSettled: refresh });
  const leave = useMutation({ mutationFn: circlesApi.leave, onSettled: refresh });
  const blocks = useQuery({ queryKey: ['circles', 'blocks'], queryFn: circlesApi.blocks });
  const unblock = useMutation({ mutationFn: circlesApi.unblock, onSettled: refresh });
  if (!home.running) return <AppText variant="bodyStrong">{t('circles.paused')}</AppText>;
  return (
    <>
      <AppText tone="muted">{t('circles.youAre', { name: `${avatarOf(home.profile?.avatar ?? '')} ${nameOf(home.profile?.nickname ?? '')}` })}</AppText>
      {join.error ? <AppText variant="bodyStrong">{problemOf(join.error)}</AppText> : null}
      {home.circles.length === 0 ? <AppText>{t('circles.none')}</AppText> : null}
      {home.circles.map((circle) => (
        <Card key={circle.id}>
          <AppText variant="heading">{t(`circles.topics.${circle.topic}`)}</AppText>
          <AppText tone="muted">
            {t(circle.language === 'en' ? 'circles.inEnglish' : 'circles.inHindi')} · {t('circles.members', { count: circle.members, max: circle.max_members })}
          </AppText>
          {circle.joined ? (
            <>
              <Button label={t('circles.open')} onPress={() => onOpen(circle.id)} testID={`open-${circle.id}`} />
              <Button variant="quiet" label={t('circles.leave')} onPress={() => leave.mutate(circle.id)} testID={`leave-${circle.id}`} />
            </>
          ) : circle.members >= circle.max_members ? (
            <AppText>{t('circles.problem.full')}</AppText>
          ) : (
            <Button variant="secondary" label={t('circles.join')} onPress={() => join.mutate(circle.id)} disabled={join.isPending} testID={`join-${circle.id}`} />
          )}
        </Card>
      ))}
      {blocks.data && blocks.data.length > 0 ? (
        <Card>
          <AppText variant="heading">{t('circles.blocked')}</AppText>
          {blocks.data.map((member) => (
            <Button key={member.id} variant="quiet" label={t('circles.unblock', { name: nameOf(member.nickname) })} onPress={() => unblock.mutate(member.id)} />
          ))}
        </Card>
      ) : null}
      <AppText variant="caption" tone="muted">
        {t('circles.contact')}
      </AppText>
    </>
  );
}
