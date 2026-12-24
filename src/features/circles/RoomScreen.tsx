import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { MultiChips } from '@/components/MultiChips';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { useAccount } from '@/features/account/store';
import { useToday } from '@/features/today/useToday';
import { parseLocalDate } from '@/lib/dates';
import { useLanguage } from '@/lib/i18n/useLanguage';

import { REACTIONS, REPORT_REASONS, circlesApi, type CircleMessage, type Reaction, type ReportReason } from './api';
import { avatarOf, useNickname } from './names';

const PAGE = 30;
const PROMPTS = ['good', 'hard', 'tried', 'thanks', 'rest'] as const;
const REFUSED = ['slow_down', 'muted', 'suspended', 'paused', 'not_member'] as const;

type Notice = { kind: 'blocked'; reason: 'hurtful' | 'contact' } | { kind: 'held' } | { kind: 'refused'; reason: string } | { kind: 'unreachable' } | { kind: 'reported' } | null;

export function RoomScreen({ circleId, onOpenHelp }: { circleId: string; onOpenHelp: () => void }) {
  const { t } = useTranslation();
  const userId = useAccount((state) => state.userId);
  const day = parseLocalDate(useToday()).day;
  const client = useQueryClient();
  const [text, setText] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [support, setSupport] = useState(false);

  const key = ['circle', userId, circleId];
  const feed = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => circlesApi.feed(circleId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => (page.length < PAGE ? undefined : page[page.length - 1]?.created_at),
    refetchInterval: 20_000,
  });
  const refresh = () => client.invalidateQueries({ queryKey: key });

  const send = useMutation({
    mutationFn: () => circlesApi.send(circleId, text),
    onSuccess: (result) => {
      if (result.result === 'blocked') return setNotice({ kind: 'blocked', reason: result.reason }); // the words stay, ready to edit
      if (result.result === 'refused') return setNotice({ kind: 'refused', reason: result.reason });
      setText('');
      setSupport(result.result === 'held' && result.support);
      setNotice(result.result === 'held' && !result.support ? { kind: 'held' } : null);
      void refresh();
    },
    onError: () => setNotice({ kind: 'unreachable' }),
  });

  const messages = (feed.data?.pages ?? []).flat().reverse();
  const refusal = notice?.kind === 'refused' ? (REFUSED.find((item) => item === notice.reason) ?? 'other') : null;

  return (
    <Screen>
      <Card>
        <AppText variant="label">{t('circles.promptTitle')}</AppText>
        <AppText>{t(`circles.prompts.${PROMPTS[day % PROMPTS.length] ?? 'good'}`)}</AppText>
      </Card>
      {feed.isError ? <AppText variant="bodyStrong">{t('circles.problem.other')}</AppText> : null}
      {feed.hasNextPage ? <Button variant="quiet" label={t('circles.earlier')} onPress={() => void feed.fetchNextPage()} testID="room-earlier" /> : null}
      {feed.data && !feed.hasNextPage ? (
        <AppText variant="caption" tone="muted">
          {t('circles.beginning')}
        </AppText>
      ) : null}
      {messages.map((message) => (
        <Message key={message.id} message={message} onChanged={refresh} onReported={() => setNotice({ kind: 'reported' })} />
      ))}

      {support ? (
        <Card testID="room-support" accessibilityLiveRegion="assertive">
          <AppText variant="heading">{t('circles.supportTitle')}</AppText>
          <AppText>{t('circles.supportBody')}</AppText>
          <Button variant="sunrise" label={t('today.safeNeedHelp')} onPress={onOpenHelp} testID="room-help" />
          <Button variant="quiet" label={t('today.safeOkay')} onPress={() => setSupport(false)} />
        </Card>
      ) : null}
      {notice ? (
        <AppText variant="bodyStrong" accessibilityLiveRegion="polite" testID="room-notice">
          {notice.kind === 'blocked' ? t(`circles.blockedMessage.${notice.reason}`) : refusal ? t(`circles.refused.${refusal}`) : notice.kind === 'held' ? t('circles.held') : notice.kind === 'reported' ? t('circles.reported') : t('circles.problem.other')}
        </AppText>
      ) : null}
      <TextField label={t('circles.write')} hint={t('circles.writeHint')} value={text} onChangeText={setText} multiline maxLength={500} testID="room-text" />
      <Button label={t(send.isPending ? 'circles.checking' : 'circles.send')} onPress={() => send.mutate()} disabled={!text.trim() || send.isPending} testID="room-send" />
      <AppText variant="caption" tone="muted">
        {t('circles.notWatched')}
      </AppText>
    </Screen>
  );
}

function Message({ message, onChanged, onReported }: { message: CircleMessage; onChanged: () => void; onReported: () => void }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const nameOf = useNickname();
  const [menu, setMenu] = useState<'closed' | 'open' | 'report' | 'block'>('closed');
  const [failed, setFailed] = useState(false);
  const act = (task: Promise<void>, after?: () => void) => {
    task
      .then(() => {
        setMenu('closed');
        setFailed(false);
        after?.();
        onChanged();
      })
      .catch(() => setFailed(true));
  };
  const react = (next: Reaction[]) => {
    const changed = REACTIONS.find((type) => next.includes(type) !== message.my_reactions.includes(type));
    if (changed) act(circlesApi.react(message.id, changed, next.includes(changed)));
  };
  const name = nameOf(message.author.nickname);
  const others = message.reactions.filter((type) => !message.my_reactions.includes(type));

  return (
    <Card testID={`message-${message.id}`}>
      <AppText variant="caption" tone="muted">
        {avatarOf(message.author.avatar)} {message.mine ? t('circles.you') : name} · {new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(message.created_at))}
      </AppText>
      <AppText>{message.body}</AppText>
      {message.waiting ? <AppText tone="muted">{t('circles.waiting')}</AppText> : null}
      {others.length > 0 ? <AppText tone="muted">{others.map((type) => t(`circles.reactions.${type}`)).join(' · ')}</AppText> : null}
      {!message.mine ? (
        <>
          <MultiChips label={t('circles.react')} options={REACTIONS.map((value) => ({ value, label: t(`circles.reactions.${value}`) }))} values={message.my_reactions} onChange={react} />
          {menu === 'closed' ? (
            <Button variant="quiet" label={t('circles.reportOrBlock')} accessibilityLabel={`${t('circles.reportOrBlock')}: ${name}`} onPress={() => setMenu('open')} testID={`menu-${message.id}`} />
          ) : null}
          {menu === 'open' ? (
            <>
              <Button variant="secondary" label={t('circles.report')} onPress={() => setMenu('report')} testID="menu-report" />
              <Button variant="secondary" label={t('circles.block', { name })} onPress={() => setMenu('block')} testID="menu-block" />
              <Button variant="quiet" label={t('common.close')} onPress={() => setMenu('closed')} />
            </>
          ) : null}
          {menu === 'report' ? (
            <>
              <AppText>{t('circles.reportWhy')}</AppText>
              {REPORT_REASONS.map((reason: ReportReason) => (
                <Button key={reason} variant="secondary" label={t(`circles.reasons.${reason}`)} onPress={() => act(circlesApi.report(message.id, reason), onReported)} testID={`report-${reason}`} />
              ))}
              <Button variant="quiet" label={t('common.close')} onPress={() => setMenu('closed')} />
            </>
          ) : null}
          {menu === 'block' ? (
            <>
              <AppText>{t('circles.blockAsk')}</AppText>
              <Button label={t('circles.blockYes')} onPress={() => act(circlesApi.block(message.author.id))} testID="block-yes" />
              <Button variant="quiet" label={t('common.close')} onPress={() => setMenu('closed')} />
            </>
          ) : null}
        </>
      ) : null}
      {failed ? <AppText variant="bodyStrong">{t('circles.problem.other')}</AppText> : null}
    </Card>
  );
}
