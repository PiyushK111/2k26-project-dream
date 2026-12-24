import type { SendResult } from '@shared/sendMessage';

import { getSupabase } from '@/lib/supabase/client';

export const REACTIONS = ['hear_you', 'me_too', 'proud'] as const;
export type Reaction = (typeof REACTIONS)[number];
export const REPORT_REASONS = ['hurtful', 'sexual', 'threat', 'contact', 'self_harm', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export interface CircleInfo {
  id: string;
  topic: 'less_scrolling' | 'feeling_alone' | 'building_myself';
  language: 'en' | 'hi';
  max_members: number;
  members: number;
  joined: boolean;
}
export interface CirclesHome {
  running: boolean;
  profile: { nickname: string; avatar: string; status: 'active' | 'muted' | 'suspended' | 'removed'; until: string | null; appeal_open: boolean } | null;
  circles: CircleInfo[];
}
export interface Member {
  id: string;
  nickname: string;
  avatar: string;
}
export interface CircleMessage {
  id: string;
  body: string;
  created_at: string;
  waiting: boolean;
  mine: boolean;
  author: Member;
  reactions: Reaction[];
  my_reactions: Reaction[];
}

/** The server's short reason, such as 'full' or 'nickname_taken'. */
export class CirclesError extends Error {}

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const client = getSupabase();
  if (!client) throw new CirclesError('not_set_up');
  const { data, error } = await client.rpc(name, args);
  if (error) throw new CirclesError(error.code === 'P0001' ? error.message : 'unreachable');
  return data as T;
}

export const circlesApi = {
  home: () => call<CirclesHome>('circles_home'),
  saveProfile: (nickname: string, avatar: string) => call<void>('save_community_profile', { p_nickname: nickname, p_avatar: avatar, p_adult: true, p_rules: true }),
  join: (circle: string) => call<void>('join_circle', { p_circle: circle }),
  leave: (circle: string) => call<void>('leave_circle', { p_circle: circle }),
  feed: (circle: string, before: string | null) => call<CircleMessage[]>('circle_feed', { p_circle: circle, p_before: before }),
  react: (message: string, type: Reaction, on: boolean) => call<void>('react_to_message', { p_message: message, p_type: type, p_on: on }),
  report: (message: string, reason: ReportReason) => call<void>('report_message', { p_message: message, p_reason: reason }),
  block: (member: string) => call<void>('block_member', { p_member: member }),
  unblock: (member: string) => call<void>('unblock_member', { p_member: member }),
  blocks: () => call<Member[]>('my_blocks'),
  appeal: (body: string) => call<void>('submit_appeal', { p_body: body }),
  /** Goes to the server check, never straight to the circle. */
  async send(circleId: string, text: string): Promise<SendResult> {
    const client = getSupabase();
    if (!client) throw new CirclesError('not_set_up');
    const { data, error } = await client.functions.invoke<SendResult>('send-message', { body: { circleId, text } });
    if (error || !data) throw new CirclesError('unreachable');
    return data;
  },
};
