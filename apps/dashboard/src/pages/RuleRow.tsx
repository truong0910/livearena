import type { Rule, RuleDo, RuleActionName } from '@livearena/shared';
import { Button, Toggle, inputCls } from '../components/ui';
import { IconClose } from '../components/icons';
import { DEFAULT_WHEEL_PRIZES } from '@livearena/shared';

export const EVENT_LABEL = {
  chat: 'Bình luận',
  gift: 'Tặng quà',
  like: 'Thả tim',
  follow: 'Follow',
  share: 'Chia sẻ',
  member: 'Vào phòng',
} as const;
type RuleEventType = keyof typeof EVENT_LABEL;

export const ACTION_LABEL: Record<RuleActionName, string> = {
  joinFloor: 'Lên sàn',
  dance: 'Nhảy điệu đặc biệt',
  addEnergy: 'Tăng năng lượng',
  firework: 'Bắn pháo hoa',
  spotlight: 'Spotlight (zoom)',
  badge: 'Gắn huy hiệu',
  alert: 'Hiện thông báo',
  chat: 'Bình luận bay',
  joinTeam: 'Vào đội',
  addScore: 'Cộng điểm',
  spin: 'Quay vòng quay',
};

export function defaultDo(action: RuleActionName): RuleDo {
  switch (action) {
    case 'dance':
      return { action, style: 'random' };
    case 'addEnergy':
      return { action, amountPerLike: 1 };
    case 'firework':
      return { action, scaleByDiamonds: true };
    case 'spotlight':
      return { action, seconds: 5 };
    case 'badge':
      return { action, badge: 'fan' };
    case 'joinTeam':
      return { action, team: 'red' };
    case 'addScore':
      return { action, points: 1, per: 'count' };
    case 'spin':
      return { action, prizes: [...DEFAULT_WHEEL_PRIZES] };
    default:
      return { action };
  }
}

const num = (v: string): number | undefined => (v === '' ? undefined : Number(v));
const small = `${inputCls} !w-28`;

export function RuleRow({
  rule,
  actions,
  onChange,
  onDelete,
}: {
  rule: Rule;
  actions: readonly RuleActionName[];
  onChange: (r: Rule) => void;
  onDelete: () => void;
}) {
  const w = rule.when;
  const d = rule.do;
  const setWhen = (patch: Partial<Rule['when']>) => {
    const next: Rule['when'] = { ...w, ...patch };
    if (!next.textMatches) delete next.textMatches;
    if (!next.giftName) delete next.giftName;
    if (next.minDiamonds === undefined || Number.isNaN(next.minDiamonds)) delete next.minDiamonds;
    onChange({ ...rule, when: next });
  };

  return (
    <div className={`rounded-ctl border border-line bg-bg px-3 py-2.5 ${rule.enabled ? '' : 'opacity-55'}`}>
      <div className="flex flex-wrap items-center gap-3">
        <Toggle checked={rule.enabled} onChange={(enabled) => onChange({ ...rule, enabled })} label="" />
        <span className="text-[13px] text-ink-3">Khi</span>
        <select
          className={small}
          value={w.type}
          onChange={(e) => onChange({ ...rule, when: { type: e.target.value as RuleEventType } })}
          aria-label="Loại sự kiện"
        >
          {Object.entries(EVENT_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {w.type === 'chat' && (
          <input
            className={`${inputCls} !w-60`}
            placeholder="vd ^!nhay · trống = mọi bình luận"
            value={w.textMatches ?? ''}
            onChange={(e) => setWhen({ textMatches: e.target.value })}
            aria-label="Nội dung khớp"
          />
        )}
        {w.type === 'gift' && (
          <>
            <input
              className={`${inputCls} !w-40`}
              placeholder="tên quà (tùy chọn)"
              value={w.giftName ?? ''}
              onChange={(e) => setWhen({ giftName: e.target.value })}
              aria-label="Tên quà"
            />
            <label className="flex items-center gap-1 text-[13px] text-ink-3">
              ≥
              <input
                type="number"
                min={0}
                className={small}
                value={w.minDiamonds ?? ''}
                onChange={(e) => setWhen({ minDiamonds: num(e.target.value) })}
                aria-label="Kim cương tối thiểu"
              />
              kim cương
            </label>
          </>
        )}
        <span className="text-[13px] text-ink-3">thì</span>
        <select
          className={`${inputCls} !w-48`}
          value={d.action}
          onChange={(e) => onChange({ ...rule, do: defaultDo(e.target.value as RuleActionName) })}
          aria-label="Hành động"
        >
          {actions.map((a) => (
            <option key={a} value={a}>
              {ACTION_LABEL[a]}
            </option>
          ))}
        </select>
        {d.action === 'dance' && (
          <select
            className={small}
            value={d.style}
            onChange={(e) => onChange({ ...rule, do: { ...d, style: e.target.value as typeof d.style } })}
            aria-label="Điệu nhảy"
          >
            <option value="random">Ngẫu nhiên</option>
            <option value="spin">Xoay</option>
            <option value="jump">Nhảy cao</option>
            <option value="wave">Vẫy tay</option>
            <option value="shuffle">Shuffle</option>
          </select>
        )}
        {d.action === 'addEnergy' && (
          <label className="flex items-center gap-1 text-[13px] text-ink-3">
            +
            <input
              type="number"
              min={1}
              className={small}
              value={d.amountPerLike}
              onChange={(e) => onChange({ ...rule, do: { ...d, amountPerLike: Number(e.target.value) } })}
              aria-label="Năng lượng mỗi like"
            />
            / like
          </label>
        )}
        {d.action === 'firework' && (
          <Toggle
            checked={d.scaleByDiamonds}
            onChange={(scaleByDiamonds) => onChange({ ...rule, do: { ...d, scaleByDiamonds } })}
            label="To theo kim cương"
          />
        )}
        {d.action === 'spotlight' && (
          <label className="flex items-center gap-1 text-[13px] text-ink-3">
            <input
              type="number"
              min={1}
              max={60}
              className={small}
              value={d.seconds}
              onChange={(e) => onChange({ ...rule, do: { ...d, seconds: Number(e.target.value) } })}
              aria-label="Số giây spotlight"
            />
            giây
          </label>
        )}
        {d.action === 'joinTeam' && (
          <select
            className={small}
            value={d.team}
            onChange={(e) => onChange({ ...rule, do: { ...d, team: e.target.value as typeof d.team } })}
            aria-label="Đội"
          >
            <option value="red">Đội Đỏ</option>
            <option value="blue">Đội Xanh</option>
          </select>
        )}
        {d.action === 'addScore' && (
          <label className="flex items-center gap-1 text-[13px] text-ink-3">
            +
            <input
              type="number"
              min={1}
              className={small}
              value={d.points}
              onChange={(e) => onChange({ ...rule, do: { ...d, points: Number(e.target.value) } })}
              aria-label="Số điểm"
            />
            <select
              className={`${inputCls} !w-40`}
              value={d.per}
              onChange={(e) => onChange({ ...rule, do: { ...d, per: e.target.value as typeof d.per } })}
              aria-label="Tính điểm theo"
            >
              <option value="event">mỗi sự kiện</option>
              <option value="count">× số like / số quà</option>
              <option value="diamond">× số kim cương</option>
            </select>
          </label>
        )}
        {d.action === 'spin' && (
          <input
            className={`${inputCls} !w-[28rem] max-w-full`}
            value={d.prizes.join(', ')}
            onChange={(e) =>
              onChange({
                ...rule,
                do: {
                  ...d,
                  prizes: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                },
              })
            }
            placeholder="Các ô, cách nhau bằng dấu phẩy"
            aria-label="Các ô vòng quay"
          />
        )}
        <label
          className="ml-auto flex items-center gap-1 text-[13px] text-ink-3"
          title="Mỗi người xem chỉ kích hoạt lại sau N giây"
        >
          Cooldown
          <input
            type="number"
            min={0}
            className={`${inputCls} !w-20`}
            value={rule.cooldownSec}
            onChange={(e) => onChange({ ...rule, cooldownSec: Number(e.target.value) || 0 })}
            aria-label="Cooldown (giây)"
          />
          s
        </label>
        <Button variant="ghost" onClick={onDelete} aria-label="Xóa luật">
          <IconClose />
        </Button>
      </div>
    </div>
  );
}
