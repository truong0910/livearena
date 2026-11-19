import { z } from 'zod';
import { LiveUser } from './events';

export const DANCE_STYLES = ['spin', 'jump', 'wave', 'shuffle'] as const;
export const DanceStyle = z.enum(DANCE_STYLES);
export type DanceStyle = z.infer<typeof DanceStyle>;

export const BADGES = ['fan'] as const;
export const Badge = z.enum(BADGES);
export type Badge = z.infer<typeof Badge>;

export const TEAMS = ['red', 'blue'] as const;
export const Team = z.enum(TEAMS);
export type Team = z.infer<typeof Team>;

export const TeamScores = z.object({ red: z.number(), blue: z.number() });
export type TeamScores = z.infer<typeof TeamScores>;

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
  // --- Game có điểm / đội / vòng chơi (Kéo Co, Đua Tim) ---
  z.object({ type: z.literal('joinTeam'), user: LiveUser, team: Team }),
  /** Do Rules Engine sinh ra; RoomState cộng điểm rồi phát `score`. */
  z.object({ type: z.literal('addScore'), user: LiveUser, points: z.number().positive() }),
  z.object({
    type: z.literal('score'),
    user: LiveUser,
    points: z.number(),
    total: z.number(),
    team: Team.optional(),
    teamScores: TeamScores,
  }),
  /** Kết thúc vòng: đội thắng (game đội) hoặc người thắng (game cá nhân). Điểm được đặt lại về 0. */
  z.object({ type: z.literal('roundWin'), team: Team.optional(), user: LiveUser.optional() }),
  // --- Vòng quay: server chọn ô trúng, overlay chỉ diễn hoạt cho khớp ---
  z.object({
    type: z.literal('spin'),
    user: LiveUser,
    prizes: z.array(z.string()).min(2).max(12),
    index: z.number().int().nonnegative(),
  }),
]);
export type GameAction = z.infer<typeof GameAction>;
export type GameActionType = GameAction['type'];
export type GameActionOf<T extends GameActionType> = Extract<GameAction, { type: T }>;

export const PlayerSnapshot = z.object({
  user: LiveUser,
  badges: z.array(Badge),
  lastActive: z.number(),
  team: Team.optional(),
  score: z.number().default(0),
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
  teamScores: TeamScores.default({ red: 0, blue: 0 }),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshot>;
