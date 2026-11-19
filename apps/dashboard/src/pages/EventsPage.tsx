import { useMemo, useState } from 'react';
import { LIVE_EVENT_TYPES, type LiveEvent, type LiveEventType } from '@livearena/shared';
import type { FeedItem } from '../useLive';
import { Button, Card, EmptyState, Toggle } from '../components/ui';

const TYPE_LABEL: Record<LiveEventType, string> = {
  chat: '💬 Bình luận',
  gift: '🎁 Quà',
  like: '❤️ Like',
  follow: '➕ Follow',
  share: '↗ Share',
  member: '👋 Vào phòng',
  roomStats: '👀 Người xem',
  streamEnd: '⏹ Kết thúc',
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
      title="Sự kiện real-time"
      actions={
        <>
          <Toggle
            checked={paused}
            onChange={togglePause}
            label={paused ? `Đã tạm dừng${newCount ? ` (+${newCount} mới)` : ''}` : 'Tạm dừng cuộn'}
          />
          <Button variant="ghost" onClick={onClear} disabled={!events.length}>
            Xóa
          </Button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Lọc theo loại">
        {LIVE_EVENT_TYPES.map((t) => (
          <button
            key={t}
            onClick={() => toggleType(t)}
            aria-pressed={types.has(t)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${
              types.has(t) ? 'border-pink-500 bg-pink-500/20 text-pink-100' : 'border-zinc-700 text-zinc-400'
            }`}
          >
            {TYPE_LABEL[t]}
          </button>
        ))}
        <select
          className="rounded-full border border-zinc-700 bg-zinc-950 px-3 py-1 text-xs"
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
        <EmptyState title="Chưa có sự kiện" hint="Kết nối TikTok LIVE hoặc dùng mục Giả lập để tạo sự kiện thử." />
      ) : (
        <ul
          className="max-h-[65vh] divide-y divide-zinc-800 overflow-y-auto rounded-xl border border-zinc-800"
          data-testid="event-feed"
        >
          {visible.map(({ event: e, filtered }) => (
            <li key={e.id} className={`flex items-start gap-3 px-3 py-2 text-sm ${filtered ? 'opacity-50' : ''}`}>
              <span className="w-16 shrink-0 font-mono text-xs text-zinc-500">
                {new Date(e.ts).toLocaleTimeString('vi-VN')}
              </span>
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                  e.source === 'tiktok' ? 'bg-cyan-900 text-cyan-200' : 'bg-violet-900 text-violet-200'
                }`}
              >
                {e.source === 'tiktok' ? 'TikTok' : 'Giả lập'}
              </span>
              <span className="w-28 shrink-0 text-zinc-300">{TYPE_LABEL[e.type]}</span>
              <span className="min-w-0 flex-1 break-words">
                {'user' in e && (
                  <b className="mr-2">
                    {e.user.nickname} <span className="font-normal text-zinc-500">@{e.user.uniqueId}</span>
                  </b>
                )}
                {detail(e)}
                {filtered && <span className="ml-2 rounded bg-red-900 px-1.5 text-xs text-red-200">Đã lọc từ cấm</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
