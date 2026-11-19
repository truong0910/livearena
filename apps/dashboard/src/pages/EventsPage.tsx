import { useMemo, useState } from 'react';
import { LIVE_EVENT_TYPES, type LiveEvent, type LiveEventType } from '@livearena/shared';
import type { FeedItem } from '../useLive';
import { Button, Card, EmptyState, Tag, Toggle } from '../components/ui';

const TYPE_LABEL: Record<LiveEventType, string> = {
  chat: 'Bình luận',
  gift: 'Quà',
  like: 'Like',
  follow: 'Follow',
  share: 'Chia sẻ',
  member: 'Vào phòng',
  roomStats: 'Người xem',
  streamEnd: 'Kết thúc',
};

function detail(e: LiveEvent): string {
  switch (e.type) {
    case 'chat':
      return e.text;
    case 'gift':
      return `${e.giftName} ×${e.count} · ${e.diamonds.toLocaleString('vi-VN')} kim cương`;
    case 'like':
      return `+${e.count} like${e.totalLikes ? ` (tổng ${e.totalLikes.toLocaleString('vi-VN')})` : ''}`;
    case 'roomStats':
      return `${e.viewerCount.toLocaleString('vi-VN')} người đang xem`;
    case 'streamEnd':
      return 'Buổi live đã kết thúc';
    default:
      return '';
  }
}

const chipCls = (on: boolean) =>
  `h-7 rounded-ctl border px-2.5 text-[12px] font-medium transition-colors ${
    on ? 'border-line-strong bg-raised text-ink' : 'border-line text-ink-3 hover:text-ink-2'
  }`;

export function EventsPage({ events, onClear }: { events: FeedItem[]; onClear: () => void }) {
  const [types, setTypes] = useState<Set<LiveEventType>>(
    () => new Set(LIVE_EVENT_TYPES.filter((t) => t !== 'roomStats')),
  );
  const [source, setSource] = useState<'all' | 'tiktok' | 'simulator'>('all');
  const [paused, setPaused] = useState(false);
  const [frozen, setFrozen] = useState<FeedItem[]>([]);

  const togglePause = (v: boolean) => {
    setPaused(v);
    if (v) setFrozen(events);
  };

  const list = paused ? frozen : events;
  const visible = useMemo(
    () => list.filter((i) => types.has(i.event.type) && (source === 'all' || i.event.source === source)),
    [list, types, source],
  );
  const newCount = paused ? Math.max(0, events.length - frozen.length) : 0;

  const toggleType = (t: LiveEventType) =>
    setTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });

  return (
    <Card
      title="Luồng sự kiện"
      actions={
        <>
          <Toggle
            checked={paused}
            onChange={togglePause}
            label={paused ? `Đã tạm dừng${newCount ? ` · ${newCount} mới` : ''}` : 'Tạm dừng'}
          />
          <Button variant="ghost" onClick={onClear} disabled={!events.length}>
            Xóa
          </Button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo loại">
        {LIVE_EVENT_TYPES.map((t) => (
          <button
            key={t}
            onClick={() => toggleType(t)}
            aria-pressed={types.has(t)}
            className={chipCls(types.has(t))}
          >
            {TYPE_LABEL[t]}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-line" aria-hidden />
        <select
          className="h-7 rounded-ctl border border-line bg-bg px-2 text-[12px] text-ink-2"
          value={source}
          onChange={(e) => setSource(e.target.value as typeof source)}
          aria-label="Lọc theo nguồn"
        >
          <option value="all">Mọi nguồn</option>
          <option value="tiktok">Chỉ TikTok</option>
          <option value="simulator">Chỉ giả lập</option>
        </select>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title="Chưa có sự kiện"
          hint="Kết nối TikTok LIVE hoặc dùng màn Giả lập để tạo sự kiện thử."
        />
      ) : (
        <ul className="max-h-[68vh] overflow-y-auto rounded-ctl border border-line" data-testid="event-feed">
          {visible.map(({ event: e, filtered }) => (
            <li
              key={e.id}
              className={`grid grid-cols-[64px_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 border-b border-line px-3 py-2 text-[13px] last:border-b-0 sm:grid-cols-[64px_84px_minmax(0,1fr)_auto] ${
                filtered ? 'opacity-50' : ''
              }`}
            >
              <span className="tnum font-mono text-[11px] text-ink-3">
                {new Date(e.ts).toLocaleTimeString('vi-VN')}
              </span>
              <span className="hidden text-ink-2 sm:inline">{TYPE_LABEL[e.type]}</span>
              <span className="min-w-0 break-words text-ink">
                <span className="mr-2 text-ink-2 sm:hidden">{TYPE_LABEL[e.type]}</span>
                {'user' in e && (
                  <span className="mr-2 font-medium">
                    {e.user.nickname} <span className="font-normal text-ink-3">@{e.user.uniqueId}</span>
                  </span>
                )}
                <span className="text-ink-2">{detail(e)}</span>
                {filtered && <span className="ml-2 text-[12px] text-warn">· đã lọc từ cấm</span>}
              </span>
              <Tag tone={e.source === 'tiktok' ? 'neutral' : 'quiet'}>
                {e.source === 'tiktok' ? 'TikTok' : 'Giả lập'}
              </Tag>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
