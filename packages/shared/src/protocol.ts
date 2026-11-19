import { z } from 'zod';
import { LiveEvent } from './events';
import { GameAction, RoomSnapshot } from './actions';

export const PROTOCOL_VERSION = 1 as const;

export const PROVIDER_STATUSES = ['idle', 'connecting', 'live', 'offline', 'error'] as const;
export const ProviderStatus = z.enum(PROVIDER_STATUSES);
export type ProviderStatus = z.infer<typeof ProviderStatus>;

export const ERROR_CODES = [
  'invalid_username',
  'not_live',
  'user_not_found',
  'sign_error',
  'rate_limited',
  'network',
  'protocol',
  'unknown',
] as const;
export const ErrorCode = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ProviderError = z.object({
  code: ErrorCode,
  /** Thông điệp tiếng Việt dễ hiểu cho streamer. */
  message: z.string(),
  detail: z.string().optional(),
});
export type ProviderError = z.infer<typeof ProviderError>;

export const HubStatus = z.object({
  tiktok: z.object({
    status: ProviderStatus,
    username: z.string().optional(),
    error: ProviderError.optional(),
    viewerCount: z.number().optional(),
    /** Epoch ms bắt đầu kết nối live thành công. */
    liveSince: z.number().optional(),
    retry: z.object({ attempt: z.number(), max: z.number(), nextInMs: z.number() }).optional(),
  }),
  simulator: z.object({ auto: z.boolean(), ratePerSec: z.number() }),
  sessionId: z.number(),
  overlays: z.record(z.string(), z.number()),
});
export type HubStatus = z.infer<typeof HubStatus>;

export const OverlayConfig = z.object({
  maxPlayers: z.number().int().min(1).max(500),
  idleTimeoutSec: z.number().int().min(10).max(3600),
  energyMax: z.number().int().min(10).max(1_000_000),
  boomSeconds: z.number().int().min(1).max(120),
});
export type OverlayConfig = z.infer<typeof OverlayConfig>;

export const Settings = OverlayConfig.extend({
  bannedWords: z.array(z.string().min(1).max(50)).max(500),
  maxActionsPerSec: z.number().int().min(1).max(200),
  maxRetries: z.number().int().min(0).max(100),
  eventLog: z.boolean(),
});
export type Settings = z.infer<typeof Settings>;

export const DEFAULT_SETTINGS: Settings = {
  maxPlayers: 150,
  idleTimeoutSec: 300,
  energyMax: 500,
  boomSeconds: 10,
  bannedWords: [],
  maxActionsPerSec: 30,
  maxRetries: 10,
  eventLog: true,
};

const envelope = <K extends string, P extends z.ZodType>(kind: K, payload: P) =>
  z.object({ v: z.literal(PROTOCOL_VERSION), kind: z.literal(kind), payload });

export const ServerMessage = z.discriminatedUnion('kind', [
  envelope('action', GameAction),
  envelope('snapshot', RoomSnapshot),
  envelope('event', z.object({ event: LiveEvent, filtered: z.boolean() })),
  envelope('status', HubStatus),
  envelope('config', OverlayConfig),
  envelope('ping', z.object({ t: z.number() })),
]);
export type ServerMessage = z.infer<typeof ServerMessage>;

export const ClientMessage = z.discriminatedUnion('kind', [envelope('ping', z.object({ t: z.number() }))]);
export type ClientMessage = z.infer<typeof ClientMessage>;

export function makeMessage<K extends ServerMessage['kind']>(
  kind: K,
  payload: Extract<ServerMessage, { kind: K }>['payload'],
): ServerMessage {
  return { v: PROTOCOL_VERSION, kind, payload } as ServerMessage;
}

export const SIMULATE_KINDS = [
  'chat',
  'like',
  'gift',
  'bigGift',
  'combo',
  'follow',
  'share',
  'member',
] as const;
export const SimulateRequest = z.object({
  kind: z.enum(SIMULATE_KINDS),
  text: z.string().max(300).optional(),
  count: z.number().int().min(1).max(1000).optional(),
});
export type SimulateRequest = z.infer<typeof SimulateRequest>;

export const AutoSimRequest = z.object({
  enabled: z.boolean(),
  ratePerSec: z.number().min(0.2).max(50),
});
export type AutoSimRequest = z.infer<typeof AutoSimRequest>;

export const ConnectRequest = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Nhập username TikTok')
    .max(100)
    .transform((s) =>
      s
        .replace(/^https?:\/\/(www\.)?tiktok\.com\//, '')
        .replace(/^@/, '')
        .replace(/\/live\/?$/, ''),
    ),
});

export const LeaderboardRow = z.object({
  userId: z.string(),
  uniqueId: z.string(),
  nickname: z.string(),
  avatarUrl: z.string().nullable(),
  comments: z.number(),
  likes: z.number(),
  diamonds: z.number(),
});
export type LeaderboardRow = z.infer<typeof LeaderboardRow>;
