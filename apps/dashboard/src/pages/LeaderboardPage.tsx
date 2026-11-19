import { useCallback, useEffect, useState } from 'react';
import type { LeaderboardRow } from '@livearena/shared';
import { api, errorMessage } from '../api';
import { Button, Card, EmptyState, ErrorBox } from '../components/ui';

type Scope = 'session' | 'total';
const MEDALS = ['🥇', '🥈', '🥉'];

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
      title="Bảng xếp hạng"
      actions={
        <>
          <div className="flex rounded-lg border border-zinc-700 p-0.5" role="group" aria-label="Phạm vi">
            {(['session', 'total'] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                aria-pressed={scope === s}
                className={`rounded-md px-3 py-1 text-sm font-semibold ${scope === s ? 'bg-pink-600 text-white' : 'text-zinc-400'}`}
              >
                {s === 'session' ? `Phiên #${sessionId}` : 'Tổng'}
              </button>
            ))}
          </div>
          <Button variant="ghost" loading={loading} onClick={() => void load()}>
            Làm mới
          </Button>
          <Button variant="danger" loading={resetting} onClick={() => void reset()}>
            Reset phiên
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
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-zinc-400 uppercase">
              <tr>
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">Người xem</th>
                <th className="py-2 pr-2 text-right">Kim cương</th>
                <th className="py-2 pr-2 text-right">Like</th>
                <th className="py-2 text-right">Bình luận</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {rows.map((r, i) => (
                <tr key={r.userId}>
                  <td className="py-2 pr-2 font-bold">{MEDALS[i] ?? i + 1}</td>
                  <td className="py-2 pr-2">
                    <b>{r.nickname}</b> <span className="text-zinc-500">@{r.uniqueId}</span>
                  </td>
                  <td className="py-2 pr-2 text-right font-mono">{r.diamonds.toLocaleString('vi-VN')}</td>
                  <td className="py-2 pr-2 text-right font-mono">{r.likes.toLocaleString('vi-VN')}</td>
                  <td className="py-2 text-right font-mono">{r.comments.toLocaleString('vi-VN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
