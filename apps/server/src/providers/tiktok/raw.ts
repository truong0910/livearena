/**
 * Kiểu tối thiểu của payload gốc mà tiktok-live-connector 2.5.0 phát ra
 * (protobuf v3 từ gói tiktok-live-proto 0.2.4). Chỉ khai báo các trường ta dùng.
 * Các kiểu này KHÔNG được export ra ngoài thư mục providers/tiktok.
 */
export interface RawImage {
  urlList?: string[];
}

export interface RawUser {
  id?: string;
  displayId?: string;
  nickname?: string;
  avatarThumb?: RawImage;
}

export interface RawUserIdentity {
  isFollowerOfAnchor?: boolean;
  isModeratorOfAnchor?: boolean;
  isSubscriberOfAnchor?: boolean;
}

export interface RawCommon {
  msgId?: string;
  createTime?: string;
}

export interface RawBase {
  common?: RawCommon;
  user?: RawUser;
  userIdentity?: RawUserIdentity;
}

export interface RawChat extends RawBase {
  content?: string;
}

export interface RawGift extends RawBase {
  giftId?: string;
  repeatCount?: number;
  /** 0 = combo đang diễn ra, khác 0 = combo kết thúc. */
  repeatEnd?: number;
  groupId?: string;
  gift?: {
    id?: string;
    name?: string;
    diamondCount?: number;
    /** type === 1 → quà có thể combo (streak). */
    type?: number;
    image?: RawImage;
  };
}

export interface RawLike extends RawBase {
  count?: number;
  total?: string;
}

export interface RawRoomUser {
  common?: RawCommon;
  total?: string;
  totalUser?: string;
}

export type RawEventName =
  'chat' | 'gift' | 'like' | 'follow' | 'share' | 'member' | 'roomUser' | 'streamEnd';
