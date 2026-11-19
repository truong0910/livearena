import { z } from 'zod';

export const EVENT_SOURCES = ['tiktok', 'simulator'] as const;
export const EventSource = z.enum(EVENT_SOURCES);
export type EventSource = z.infer<typeof EventSource>;

export const LiveUser = z.object({
  id: z.string().min(1),
  uniqueId: z.string(),
  nickname: z.string(),
  avatarUrl: z.string().url().optional(),
  isFollower: z.boolean().optional(),
  isModerator: z.boolean().optional(),
  isSubscriber: z.boolean().optional(),
});
export type LiveUser = z.infer<typeof LiveUser>;

const base = {
  id: z.string().min(1),
  ts: z.number().int().nonnegative(),
  source: EventSource,
};

export const ChatEvent = z.object({ type: z.literal('chat'), ...base, user: LiveUser, text: z.string() });
export const GiftEvent = z.object({
  type: z.literal('gift'),
  ...base,
  user: LiveUser,
  giftId: z.number().int(),
  giftName: z.string(),
  /** Tổng kim cương = giá 1 quà × count. */
  diamonds: z.number().nonnegative(),
  count: z.number().int().positive(),
  imageUrl: z.string().url().optional(),
});
export const LikeEvent = z.object({
  type: z.literal('like'),
  ...base,
  user: LiveUser,
  count: z.number().int().positive(),
  totalLikes: z.number().int().nonnegative().optional(),
});
export const FollowEvent = z.object({ type: z.literal('follow'), ...base, user: LiveUser });
export const ShareEvent = z.object({ type: z.literal('share'), ...base, user: LiveUser });
export const MemberEvent = z.object({ type: z.literal('member'), ...base, user: LiveUser });
export const RoomStatsEvent = z.object({
  type: z.literal('roomStats'),
  ...base,
  viewerCount: z.number().int().nonnegative(),
});
export const StreamEndEvent = z.object({ type: z.literal('streamEnd'), ...base });

export const LiveEvent = z.discriminatedUnion('type', [
  ChatEvent,
  GiftEvent,
  LikeEvent,
  FollowEvent,
  ShareEvent,
  MemberEvent,
  RoomStatsEvent,
  StreamEndEvent,
]);
export type LiveEvent = z.infer<typeof LiveEvent>;
export type LiveEventType = LiveEvent['type'];
export type LiveEventOf<T extends LiveEventType> = Extract<LiveEvent, { type: T }>;

export const LIVE_EVENT_TYPES = [
  'chat',
  'gift',
  'like',
  'follow',
  'share',
  'member',
  'roomStats',
  'streamEnd',
] as const satisfies readonly LiveEventType[];

/** Sự kiện có gắn người dùng (loại trừ roomStats/streamEnd). */
export type UserEvent = Extract<LiveEvent, { user: LiveUser }>;
export function hasUser(e: LiveEvent): e is UserEvent {
  return 'user' in e;
}
