import { useCallback, useEffect, useState } from 'react';
import type { LeaderboardRow } from '@livearena/shared';
import { api, errorMessage } from '../api';
import { Button, Card, EmptyState, ErrorBox } from '../components/ui';
import { IconRefresh } from '../components/icons';

type Scope = 'session' | 'total';

export function LeaderboardPage({ sessionId }: { sessionId: number }) {
  const [scope, setScope] = useState<Scope>('session');
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api<{ rows: LeaderboardRow[] }>(`/api/leaderboard?scope=${scope}`);
      setRows(r.rows);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 5000);
    return () => clearInterval(id);
  }, [load, sessionId]);

  const reset = async () => {
    if (!window.confirm('Bắt đầu phiên mới? Bảng xếp hạng phiên sẽ về 0 (tổng vẫn được giữ).')) return;
    setResetting(true);
    try {
      await api('/api/session/reset', { body: {} });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setResetting(false);
    }
  };

  return (
    <Card
      title="Người xem nổi bật"
      actions={
        <>
          <div className="flex h-8 rounded-ctl border border-line p-0.5" role="group" aria-label="Phạm vi">
            {(['session', 'total'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                aria-pressed={scope === s}
                className={`rounded-[3px] px-2.5 text-[12px] font-medium transition-colors ${
                  scope === s ? 'bg-raised text-ink' : 'text-ink-3 hover:text-ink-2'
                }`}
              >
                {s === 'session' ? `Phiên #${sessionId}` : 'Tất cả phiên'}
              </button>
            ))}
          </div>
          <Button variant="ghost" loading={loading} onClick={() => void load()}>
            {!loading && <IconRefresh />}
            Làm mới
          </Button>
          <Button variant="danger" loading={resetting} onClick={() => void reset()}>
            Bắt đầu phiên mới
          </Button>
        </>
      }
    >
      <ErrorBox message={error} onRetry={() => void load()} />
      {rows && rows.length === 0 && (
        <EmptyState title="Chưa có dữ liệu" hint="Bình luận, like và quà sẽ được tính vào đây." />
      )}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-line text-left text-[12px] text-ink-3">
                <th className="w-10 py-2 pr-2 font-medium">#</th>
                <th className="py-2 pr-2 font-medium">Người xem</th>
                <th className="py-2 pr-4 text-right font-medium">Kim cương</th>
                <th className="py-2 pr-4 text-right font-medium">Like</th>
                <th className="py-2 text-right font-medium">Bình luận</th>
              </tr>
            </thead>
            <tbody className="tnum">
              {rows.map((r, i) => (
                <tr key={r.userId} className="border-b border-line last:border-b-0 hover:bg-raised/50">
                  <td className={`py-2 pr-2 ${i < 3 ? 'font-semibold text-ink' : 'text-ink-3'}`}>{i + 1}</td>
                  <td className="py-2 pr-2">
                    <span className="font-medium text-ink">{r.nickname}</span>{' '}
                    <span className="text-ink-3">@{r.uniqueId}</span>
                  </td>
                  <td className="py-2 pr-4 text-right text-ink">{r.diamonds.toLocaleString('vi-VN')}</td>
                  <td className="py-2 pr-4 text-right text-ink-2">{r.likes.toLocaleString('vi-VN')}</td>
                  <td className="py-2 text-right text-ink-2">{r.comments.toLocaleString('vi-VN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
