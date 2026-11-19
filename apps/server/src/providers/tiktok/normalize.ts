import { createHash } from 'node:crypto';
import type { EventSource, LiveEvent, LiveEventOf, LiveUser } from '@livearena/shared';
import type {
  RawBase,
  RawChat,
  RawCommon,
  RawEventName,
  RawGift,
  RawImage,
  RawLike,
  RawRoomUser,
} from './raw';

/** Cập nhật quà trước khi gộp combo (xem GiftStreakTracker). */
export interface GiftUpdate {
  streakKey: string;
  streakable: boolean;
  ended: boolean;
  event: LiveEventOf<'gift'>;
}

export type Normalized = { kind: 'event'; event: LiveEvent } | { kind: 'gift'; update: GiftUpdate };

function firstUrl(img: RawImage | undefined): string | undefined {
  const url = img?.urlList?.find((u) => typeof u === 'string' && u.startsWith('https://'));
  if (!url) return undefined;
  try {
    return new URL(url).toString();
  } catch {
    return undefined;
  }
}

function toTs(common: RawCommon | undefined, now: number): number {
  const n = Number(common?.createTime);
  if (!Number.isFinite(n) || n <= 0) return now;
  return n < 1e12 ? n * 1000 : n; // giây → ms
}

function eventId(type: string, raw: RawBase, extra: string): string {
  const msgId = raw.common?.msgId;
  if (msgId && msgId !== '0') return `tt:${msgId}`;
  const h = createHash('sha1')
    .update(`${type}|${raw.user?.id ?? ''}|${raw.common?.createTime ?? ''}|${extra}`)
    .digest('hex');
  return `tth:${h.slice(0, 20)}`;
}

export function toUser(raw: RawBase): LiveUser | null {
  const u = raw.user;
  const id = u?.id && u.id !== '0' ? u.id : u?.displayId;
  if (!u || !id) return null;
  const uniqueId = u.displayId ?? '';
  const avatarUrl = firstUrl(u.avatarThumb);
  const ident = raw.userIdentity;
  return {
    id,
    uniqueId,
    nickname: u.nickname || uniqueId || 'Ẩn danh',
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(ident?.isFollowerOfAnchor !== undefined ? { isFollower: ident.isFollowerOfAnchor } : {}),
    ...(ident?.isModeratorOfAnchor !== undefined ? { isModerator: ident.isModeratorOfAnchor } : {}),
    ...(ident?.isSubscriberOfAnchor !== undefined ? { isSubscriber: ident.isSubscriberOfAnchor } : {}),
  };
}

/**
 * Chuẩn hóa payload gốc của tiktok-live-connector thành LiveEvent.
 * Trả về null nếu payload thiếu dữ liệu bắt buộc. Payload gốc không bao giờ đi ra khỏi hàm này.
 */
export function normalize(
  name: RawEventName,
  raw: unknown,
  now: number,
  source: EventSource = 'tiktok',
): Normalized | null {
  const r = (raw ?? {}) as RawBase;
  const ts = toTs(r.common, now);
  if (name === 'roomUser') {
    const ru = raw as RawRoomUser;
    const viewerCount = Number(ru.total ?? ru.totalUser);
    if (!Number.isFinite(viewerCount)) return null;
    return {
      kind: 'event',
      event: { type: 'roomStats', id: eventId('roomStats', r, String(viewerCount)), ts, source, viewerCount },
    };
  }
  if (name === 'streamEnd') {
    return { kind: 'event', event: { type: 'streamEnd', id: `end:${now}`, ts: now, source } };
  }
  const user = toUser(r);
  if (!user) return null;
  switch (name) {
    case 'chat': {
      const text = (r as RawChat).content ?? '';
      return { kind: 'event', event: { type: 'chat', id: eventId('chat', r, text), ts, source, user, text } };
    }
    case 'like': {
      const l = r as RawLike;
      const count = Math.max(1, Math.floor(l.count ?? 1));
      const total = Number(l.total);
      return {
        kind: 'event',
        event: {
          type: 'like',
          id: eventId('like', r, String(count)),
          ts,
          source,
          user,
          count,
          ...(Number.isFinite(total) && total >= 0 ? { totalLikes: total } : {}),
        },
      };
    }
    case 'follow':
    case 'share':
    case 'member':
      return { kind: 'event', event: { type: name, id: eventId(name, r, ''), ts, source, user } };
    case 'gift':
      return normalizeGift(r as RawGift, user, ts, source);
  }
}

function normalizeGift(g: RawGift, user: LiveUser, ts: number, source: EventSource): Normalized | null {
  const giftId = Number(g.giftId ?? g.gift?.id);
  if (!Number.isFinite(giftId)) return null;
  const count = Math.max(1, Math.floor(g.repeatCount ?? 1));
  const unit = Math.max(0, g.gift?.diamondCount ?? 0);
  const imageUrl = firstUrl(g.gift?.image);
  const event: LiveEventOf<'gift'> = {
    type: 'gift',
    id: eventId('gift', g, `${giftId}:${count}:${g.repeatEnd ?? 0}`),
    ts,
    source,
    user,
    giftId,
    giftName: g.gift?.name || `Gift ${giftId}`,
    diamonds: unit * count,
    count,
    ...(imageUrl ? { imageUrl } : {}),
  };
  return {
    kind: 'gift',
    update: {
      streakKey: `${user.id}:${giftId}:${g.groupId || '0'}`,
      streakable: g.gift?.type === 1,
      ended: Boolean(g.repeatEnd),
      event,
    },
  };
}
