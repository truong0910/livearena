import { z } from 'zod';
import { LIVE_EVENT_TYPES } from './events';
import { Badge, Team } from './actions';

function isValidRegex(s: string): boolean {
  try {
    new RegExp(s, 'iu');
    return true;
  } catch {
    return false;
  }
}

export const RuleCondition = z.object({
  type: z.enum(LIVE_EVENT_TYPES),
  /** Regex (không phân biệt hoa thường) áp dụng cho nội dung bình luận. */
  textMatches: z.string().max(200).refine(isValidRegex, 'Biểu thức chính quy không hợp lệ').optional(),
  giftName: z.string().max(100).optional(),
  minDiamonds: z.number().nonnegative().optional(),
});
export type RuleCondition = z.infer<typeof RuleCondition>;

export const RuleDo = z.discriminatedUnion('action', [
  z.object({ action: z.literal('joinFloor') }),
  z.object({ action: z.literal('dance'), style: z.enum(['random', 'spin', 'jump', 'wave', 'shuffle']) }),
  z.object({ action: z.literal('addEnergy'), amountPerLike: z.number().positive().max(1000) }),
  z.object({ action: z.literal('firework'), scaleByDiamonds: z.boolean() }),
  z.object({ action: z.literal('spotlight'), seconds: z.number().positive().max(60) }),
  z.object({ action: z.literal('badge'), badge: Badge }),
  z.object({ action: z.literal('alert') }),
  z.object({ action: z.literal('chat') }),
  z.object({ action: z.literal('joinTeam'), team: Team }),
  z.object({
    action: z.literal('addScore'),
    points: z.number().positive().max(10_000),
    /** event: mỗi sự kiện · count: nhân số like/số quà · diamond: nhân số kim cương. */
    per: z.enum(['event', 'count', 'diamond']),
  }),
  z.object({
    action: z.literal('spin'),
    prizes: z.array(z.string().trim().min(1).max(40)).min(2).max(12),
  }),
]);
export type RuleDo = z.infer<typeof RuleDo>;
export type RuleActionName = RuleDo['action'];
export const RULE_ACTIONS = [
  'joinFloor',
  'dance',
  'addEnergy',
  'firework',
  'spotlight',
  'badge',
  'alert',
  'chat',
  'joinTeam',
  'addScore',
  'spin',
] as const satisfies readonly RuleActionName[];

export const Rule = z.object({
  enabled: z.boolean().default(true),
  when: RuleCondition,
  do: RuleDo,
  /** Cooldown theo từng người xem cho luật này (giây). 0 = không giới hạn. */
  cooldownSec: z.number().nonnegative().max(3600).default(0),
});
export type Rule = z.infer<typeof Rule>;
export type RuleInput = z.input<typeof Rule>;

export const RuleSet = z.array(Rule).max(100);
export type RuleSet = z.infer<typeof RuleSet>;
