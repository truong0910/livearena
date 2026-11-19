import { useEffect, useState, type FormEvent } from 'react';
import type { HubStatus } from '@livearena/shared';
import { api, errorMessage } from '../api';
import { Button, Card, ErrorBox, StatusBadge, inputCls } from '../components/ui';

function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h > 0 ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function ConnectPage({ status, onStatus }: { status: HubStatus; onStatus: (s: HubStatus) => void }) {
  const t = status.tiktok;
  const [username, setUsername] = useState(() => t.username ?? localStorage.getItem('livearena.username') ?? '');
  const [busy, setBusy] = useState<'connect' | 'disconnect' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const connect = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('connect');
    setError(null);
    localStorage.setItem('livearena.username', username);
    try {
      onStatus(await api<HubStatus>('/api/connect', { body: { username } }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    setBusy('disconnect');
    setError(null);
    try {
      onStatus(await api<HubStatus>('/api/disconnect', { body: {} }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card title="Kết nối TikTok LIVE">
        <form onSubmit={connect} className="flex flex-col gap-3 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Username TikTok</span>
            <div className="flex items-center rounded-lg border border-zinc-700 bg-zinc-950 focus-within:border-pink-500">
              <span className="pl-3 text-zinc-500">@</span>
              <input
                className={`${inputCls} border-0 focus:border-0`}
                placeholder="username đang live (ví dụ: tenkenh)"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={busy !== null}
                autoComplete="off"
                name="username"
              />
            </div>
          </label>
          <Button type="submit" variant="primary" loading={busy === 'connect'} disabled={!username.trim()}>
            Kết nối
          </Button>
          <Button
            type="button"
            onClick={() => void disconnect()}
            loading={busy === 'disconnect'}
            disabled={t.status === 'idle'}
          >
            Ngắt
          </Button>
        </form>
        <div className="mt-3">
          <ErrorBox message={error} />
        </div>
      </Card>

      <Card title="Trạng thái">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <dt className="text-xs text-zinc-400">Trạng thái</dt>
            <dd className="mt-1">
              <StatusBadge status={t.status} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-400">Kênh</dt>
            <dd className="mt-1 font-semibold">{t.username ? `@${t.username}` : '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-400">Người xem</dt>
            <dd className="mt-1 text-xl font-bold">{t.viewerCount?.toLocaleString('vi-VN') ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-400">Thời lượng phiên</dt>
            <dd className="mt-1 font-mono text-xl font-bold">
              {t.status === 'live' && t.liveSince ? duration(now - t.liveSince) : '—'}
            </dd>
          </div>
        </dl>
        {t.error && (
          <div className="mt-4 space-y-1 rounded-xl border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-100">
            <p className="font-semibold">{t.error.message}</p>
            {t.retry && (
              <p className="text-amber-300">
                Tự thử lại lần {t.retry.attempt}/{t.retry.max} sau khoảng {Math.ceil(t.retry.nextInMs / 1000)} giây.
              </p>
            )}
            {t.error.detail && <p className="font-mono text-xs break-all text-amber-400/70">{t.error.detail}</p>}
          </div>
        )}
        <p className="mt-4 text-sm text-zinc-400">
          Chưa live? Vào mục <b>Giả lập</b> để bắn sự kiện thử và xem overlay hoạt động mà không cần TikTok.
        </p>
      </Card>
    </div>
  );
}
