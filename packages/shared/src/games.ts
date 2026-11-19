import { RuleSet, type RuleInput } from './rules';
import type { RuleActionName } from './rules';

export interface GameManifest {
  id: string;
  name: string;
  description: string;
  /** Nền trong suốt mặc định (có thể đổi bằng ?transparent=0/1). */
  transparentByDefault: boolean;
  supportedActions: readonly RuleActionName[];
  defaultRules: RuleSet;
  /**
   * Vòng chơi có điểm (tùy chọn). `team`: thắng khi chênh lệch điểm hai đội ≥ target (kéo co).
   * `solo`: thắng khi một người đạt target (đua). Thắng xong điểm về 0, bắt đầu vòng mới.
   */
  round?: { mode: 'team' | 'solo'; target: number };
}

/** Các ô mặc định của Vòng Quay May Mắn (streamer sửa được ở màn Luật chơi). */
export const DEFAULT_WHEEL_PRIZES = [
  'Hát 1 bài',
  'Chống đẩy 10 cái',
  'Gọi tên cảm ơn',
  'Nhảy 15 giây',
  'Kể chuyện cười',
  'Uống 1 ngụm nước',
  'Thêm 1 lượt quay',
  'Đọc rap 10 giây',
];

function rules(input: RuleInput[]): RuleSet {
  return RuleSet.parse(input);
}

/**
 * Registry game phía "dữ liệu": server dùng để lấy luật mặc định, dashboard dùng để liệt kê overlay.
 * Phần hiển thị nằm ở apps/overlay/src/games/<id>/ và đăng ký trong apps/overlay/src/games/registry.ts.
 */
export const GAMES: readonly GameManifest[] = [
  {
    id: 'dance-floor',
    name: 'Sàn Nhảy LIVE',
    description: 'Bình luận để lên sàn, thả tim để bùng nổ, tặng quà để bắn pháo hoa.',
    transparentByDefault: false,
    supportedActions: ['joinFloor', 'dance', 'addEnergy', 'firework', 'spotlight', 'badge'],
    defaultRules: rules([
      { when: { type: 'chat' }, do: { action: 'joinFloor' } },
      {
        when: { type: 'chat', textMatches: '^!nhay' },
        do: { action: 'dance', style: 'random' },
        cooldownSec: 3,
      },
      { when: { type: 'like' }, do: { action: 'addEnergy', amountPerLike: 1 } },
      { when: { type: 'gift', minDiamonds: 1 }, do: { action: 'firework', scaleByDiamonds: true } },
      { when: { type: 'gift', minDiamonds: 99 }, do: { action: 'spotlight', seconds: 5 } },
      { when: { type: 'follow' }, do: { action: 'badge', badge: 'fan' } },
    ]),
  },
  {
    id: 'alerts',
    name: 'Thông báo',
    description: 'Thông báo quà, follow, share và bình luận bay ngang màn hình.',
    transparentByDefault: true,
    supportedActions: ['alert', 'chat'],
    defaultRules: rules([
      { when: { type: 'gift' }, do: { action: 'alert' } },
      { when: { type: 'follow' }, do: { action: 'alert' } },
      { when: { type: 'share' }, do: { action: 'alert' } },
      { when: { type: 'chat' }, do: { action: 'chat' } },
    ]),
  },
  {
    id: 'tug-of-war',
    name: 'Kéo Co Đỏ – Xanh',
    description: 'Bình luận 1 vào đội Đỏ, 2 vào đội Xanh. Thả tim và tặng quà để kéo dây về phía đội mình.',
    transparentByDefault: false,
    supportedActions: ['joinTeam', 'addScore'],
    round: { mode: 'team', target: 600 },
    defaultRules: rules([
      // (?=\s|$) thay cho \b: \b của JS chỉ hiểu chữ ASCII nên "đỏ" sẽ không bao giờ khớp.
      {
        when: { type: 'chat', textMatches: '^\\s*(1|đỏ|do)(?=\\s|$)' },
        do: { action: 'joinTeam', team: 'red' },
      },
      {
        when: { type: 'chat', textMatches: '^\\s*(2|xanh)(?=\\s|$)' },
        do: { action: 'joinTeam', team: 'blue' },
      },
      { when: { type: 'like' }, do: { action: 'addScore', points: 1, per: 'count' } },
      { when: { type: 'gift' }, do: { action: 'addScore', points: 5, per: 'diamond' } },
    ]),
  },
  {
    id: 'heart-race',
    name: 'Đua Tim',
    description: 'Bình luận để vào đường đua, thả tim để chạy, tặng quà để tăng tốc. Ai về đích trước thắng.',
    transparentByDefault: false,
    supportedActions: ['joinFloor', 'addScore'],
    round: { mode: 'solo', target: 500 },
    defaultRules: rules([
      { when: { type: 'chat' }, do: { action: 'joinFloor' } },
      { when: { type: 'like' }, do: { action: 'addScore', points: 1, per: 'count' } },
      { when: { type: 'gift' }, do: { action: 'addScore', points: 5, per: 'diamond' } },
    ]),
  },
  {
    id: 'lucky-wheel',
    name: 'Vòng Quay May Mắn',
    description: 'Tặng quà để quay vòng; ô trúng hiện kèm tên người tặng. Sửa các ô ở màn Luật chơi.',
    transparentByDefault: true,
    supportedActions: ['spin'],
    defaultRules: rules([
      { when: { type: 'gift', minDiamonds: 1 }, do: { action: 'spin', prizes: DEFAULT_WHEEL_PRIZES } },
    ]),
  },
  {
    id: 'hello-game',
    name: 'Hello Game (mẫu)',
    description: 'Game mẫu tối giản để học cách viết game mới.',
    transparentByDefault: true,
    supportedActions: ['joinFloor'],
    defaultRules: rules([{ when: { type: 'chat' }, do: { action: 'joinFloor' } }]),
  },
];

export function findGame(id: string): GameManifest | undefined {
  return GAMES.find((g) => g.id === id);
}
