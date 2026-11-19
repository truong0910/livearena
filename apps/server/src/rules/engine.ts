import {
  DANCE_STYLES,
  hasUser,
  type GameAction,
  type LiveEvent,
  type Rule,
  type RuleCondition,
  type RuleDo,
  type RuleSet,
} from '@livearena/shared';

export interface QueuedAction {
  action: GameAction;
  priority: number;
}

export interface EvalContext {
  now: number;
  /** Thời điểm lần cuối luật (khóa) được kích hoạt, dùng cho cooldown. */
  lastFired: (key: string) => number | undefined;
  /** Nguồn ngẫu nhiên (inject để test được). */
  random: () => number;
}

export interface EvalResult {
  actions: QueuedAction[];
  /** Các khóa cooldown vừa kích hoạt; bên gọi ghi lại với ctx.now. */
  fired: string[];
}

const DANCE_SECONDS = 3;
const regexCache = new Map<string, RegExp>();

function regex(src: string): RegExp {
  let r = regexCache.get(src);
  if (!r) {
    r = new RegExp(src, 'iu');
    if (regexCache.size > 500) regexCache.clear();
    regexCache.set(src, r);
  }
  return r;
}

/** Độ ưu tiên: quà lớn > follow/share > like > comment > vào phòng. */
export function priorityOf(e: LiveEvent): number {
  switch (e.type) {
    case 'gift':
      return 1000 + Math.min(e.diamonds, 1_000_000);
    case 'follow':
    case 'share':
      return 500;
    case 'like':
      return 200;
    case 'chat':
      return 100;
    default:
      return 50;
  }
}

export function matches(cond: RuleCondition, e: LiveEvent): boolean {
  if (cond.type !== e.type) return false;
  if (cond.textMatches !== undefined && (e.type !== 'chat' || !regex(cond.textMatches).test(e.text)))
    return false;
  if (
    cond.giftName !== undefined &&
    (e.type !== 'gift' || e.giftName.toLowerCase() !== cond.giftName.toLowerCase())
  )
    return false;
  if (cond.minDiamonds !== undefined && (e.type !== 'gift' || e.diamonds < cond.minDiamonds)) return false;
  return true;
}

/** Quy mô pháo hoa theo kim cương: 1💎 → 1, 100💎 → 3, 10k💎 → 5. */
export function fireworkScale(diamonds: number): number {
  return Math.min(5, Math.max(1, 1 + Math.log10(Math.max(1, diamonds))));
}

export function toAction(d: RuleDo, e: LiveEvent, random: () => number): GameAction | null {
  if (d.action === 'addEnergy') {
    return { type: 'addEnergy', amount: d.amountPerLike * (e.type === 'like' ? e.count : 1) };
  }
  if (!hasUser(e)) return null;
  const user = e.user;
  switch (d.action) {
    case 'joinFloor':
      return { type: 'joinFloor', user };
    case 'dance': {
      const style =
        d.style === 'random' ? (DANCE_STYLES[Math.floor(random() * DANCE_STYLES.length)] ?? 'spin') : d.style;
      return { type: 'dance', user, style, seconds: DANCE_SECONDS };
    }
    case 'firework': {
      const diamonds = e.type === 'gift' ? e.diamonds : 0;
      return { type: 'firework', user, diamonds, scale: d.scaleByDiamonds ? fireworkScale(diamonds) : 1 };
    }
    case 'spotlight':
      return { type: 'spotlight', user, seconds: d.seconds, giftName: e.type === 'gift' ? e.giftName : '' };
    case 'badge':
      return { type: 'badge', user, badge: d.badge };
    case 'alert':
      if (e.type === 'gift') {
        return {
          type: 'alert',
          kind: 'gift',
          user,
          giftName: e.giftName,
          count: e.count,
          diamonds: e.diamonds,
          ...(e.imageUrl ? { imageUrl: e.imageUrl } : {}),
        };
      }
      if (e.type === 'follow' || e.type === 'share') return { type: 'alert', kind: e.type, user };
      return null;
    case 'chat':
      return e.type === 'chat' ? { type: 'chat', user, text: e.text } : null;
    case 'joinTeam':
      return { type: 'joinTeam', user, team: d.team };
    case 'addScore': {
      const mult =
        d.per === 'event'
          ? 1
          : d.per === 'count'
            ? e.type === 'like' || e.type === 'gift'
              ? e.count
              : 1
            : e.type === 'gift'
              ? e.diamonds
              : 0;
      const points = d.points * mult;
      return points > 0 ? { type: 'addScore', user, points } : null;
    }
    case 'spin':
      // Server chọn ô trúng (overlay chỉ diễn hoạt) để mọi overlay đang mở thấy cùng một kết quả.
      return { type: 'spin', user, prizes: d.prizes, index: Math.floor(random() * d.prizes.length) };
  }
}

function cooldownKey(index: number, rule: Rule, e: LiveEvent): string {
  return `${index}:${rule.do.action}:${hasUser(e) ? e.user.id : '*'}`;
}

/**
 * Hàm thuần: event + bộ luật → danh sách action kèm độ ưu tiên.
 * Không đọc đồng hồ hay random toàn cục; mọi thứ đi qua ctx.
 */
export function evaluate(rules: RuleSet, e: LiveEvent, ctx: EvalContext): EvalResult {
  const actions: QueuedAction[] = [];
  const fired: string[] = [];
  const priority = priorityOf(e);
  rules.forEach((rule, i) => {
    if (!rule.enabled || !matches(rule.when, e)) return;
    const key = cooldownKey(i, rule, e);
    if (rule.cooldownSec > 0) {
      const last = ctx.lastFired(key);
      if (last !== undefined && ctx.now - last < rule.cooldownSec * 1000) return;
    }
    const action = toAction(rule.do, e, ctx.random);
    if (!action) return;
    actions.push({ action, priority });
    if (rule.cooldownSec > 0) fired.push(key);
  });
  return { actions, fired };
}
