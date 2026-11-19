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
}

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
