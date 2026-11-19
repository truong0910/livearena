import { z } from 'zod';
import { LiveUser } from './events';

export const DANCE_STYLES = ['spin', 'jump', 'wave', 'shuffle'] as const;
export const DanceStyle = z.enum(DANCE_STYLES);
export type DanceStyle = z.infer<typeof DanceStyle>;

export const BADGES = ['fan'] as const;
export const Badge = z.enum(BADGES);
export type Badge = z.infer<typeof Badge>;

export const TopEntry = z.object({ user: LiveUser, diamonds: z.number().nonnegative() });
export type TopEntry = z.infer<typeof TopEntry>;

/** Action gửi tới overlay. Một số action do Rules Engine sinh ra, số khác do server state sinh ra. */
export const GameAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('joinFloor'), user: LiveUser }),
  z.object({ type: z.literal('leaveFloor'), userId: z.string() }),
  z.object({ type: z.literal('dance'), user: LiveUser, style: DanceStyle, seconds: z.number().positive() }),
  z.object({ type: z.literal('addEnergy'), amount: z.number().nonnegative() }),
  z.object({ type: z.literal('energy'), value: z.number().nonnegative(), max: z.number().positive() }),
  z.object({ type: z.literal('boom'), seconds: z.number().positive() }),
  z.object({
    type: z.literal('firework'),
    user: LiveUser,
    diamonds: z.number().nonnegative(),
    /** 1 = pháo hoa nhỏ, tăng dần theo kim cương, tối đa 5. */
    scale: z.number().min(0.5).max(5),
  }),
  z.object({
    type: z.literal('spotlight'),
    user: LiveUser,
    seconds: z.number().positive(),
    giftName: z.string(),
  }),
  z.object({ type: z.literal('badge'), user: LiveUser, badge: Badge }),
  z.object({ type: z.literal('top'), entries: z.array(TopEntry).max(10) }),
  z.object({
    type: z.literal('alert'),
    kind: z.enum(['gift', 'follow', 'share']),
    user: LiveUser,
    giftName: z.string().optional(),
    count: z.number().int().positive().optional(),
    diamonds: z.number().nonnegative().optional(),
    imageUrl: z.string().url().optional(),
  }),
  z.object({ type: z.literal('chat'), user: LiveUser, text: z.string() }),
]);
export type GameAction = z.infer<typeof GameAction>;
export type GameActionType = GameAction['type'];
export type GameActionOf<T extends GameActionType> = Extract<GameAction, { type: T }>;

export const PlayerSnapshot = z.object({
  user: LiveUser,
  badges: z.array(Badge),
  lastActive: z.number(),
});
export type PlayerSnapshot = z.infer<typeof PlayerSnapshot>;

/** Trạng thái game server giữ lại để overlay reload không mất dữ liệu. */
export const RoomSnapshot = z.object({
  game: z.string(),
  players: z.array(PlayerSnapshot),
  energy: z.object({ value: z.number(), max: z.number().positive() }),
  top: z.array(TopEntry),
  /** Epoch ms khi chế độ BÙNG NỔ kết thúc (0 nếu không). */
  boomUntil: z.number(),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshot>;
