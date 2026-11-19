import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { HubStatus } from '@livearena/shared';
import { api, errorMessage } from '../api';
import { Button, Card, ErrorBox, StatusBadge, fieldLabelCls } from '../components/ui';

function duration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h > 0 ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
      <dt className="text-[13px] text-ink-3">{label}</dt>
      <dd className="text-right text-[13px] text-ink">{children}</dd>
    </div>
  );
}

export function ConnectPage({ status, onStatus }: { status: HubStatus; onStatus: (s: HubStatus) => void }) {
  const t = status.tiktok;
  const [username, setUsername] = useState(
    () => t.username ?? localStorage.getItem('livearena.username') ?? '',
  );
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
    <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-4">
        <Card title="Kênh TikTok">
          <form onSubmit={connect} className="space-y-3">
            <label className="block space-y-1.5">
              <span className={fieldLabelCls}>Username đang live</span>
              <div className="flex h-9 items-center rounded-ctl border border-line bg-bg transition-colors focus-within:border-action hover:border-line-strong">
                <span className="pl-3 text-ink-3">@</span>
                <input
                  className="h-full w-full bg-transparent px-1.5 text-[14px] text-ink outline-none disabled:opacity-45"
                  placeholder="tenkenh"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={busy !== null}
                  autoComplete="off"
                  spellCheck={false}
                  name="username"
                />
              </div>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="submit"
                variant="primary"
                loading={busy === 'connect'}
                disabled={!username.trim()}
              >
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
              <span className="text-[12px] text-ink-3">Dán cả link tiktok.com/@ten/live cũng được.</span>
            </div>
            <ErrorBox message={error} />
          </form>
        </Card>

        {t.error && (
          <section role="status" className="rounded-panel border border-warn/40 bg-warn-dim px-4 py-3.5">
            <p className="text-[14px] font-medium text-[#f0c9a3]">{t.error.message}</p>
            {t.retry && (
              <p className="mt-1 text-[13px] text-warn">
                Tự thử lại lần {t.retry.attempt}/{t.retry.max} sau khoảng {Math.ceil(t.retry.nextInMs / 1000)}{' '}
                giây.
              </p>
            )}
            {t.error.detail && (
              <p className="mt-2 font-mono text-[11px] break-all text-ink-3">{t.error.detail}</p>
            )}
          </section>
        )}

        <p className="text-[13px] text-ink-3">
          Chưa live? Mở màn <span className="text-ink-2">Giả lập</span> để bắn sự kiện thử và xem overlay chạy
          mà không cần TikTok.
        </p>
      </div>

      <Card title="Phiên hiện tại">
        <dl>
          <Row label="Trạng thái">
            <StatusBadge status={t.status} />
          </Row>
          <Row label="Kênh">{t.username ? `@${t.username}` : <span className="text-ink-3">—</span>}</Row>
          <Row label="Người xem">
            <span className="tnum">
              {t.viewerCount?.toLocaleString('vi-VN') ?? <span className="text-ink-3">—</span>}
            </span>
          </Row>
          <Row label="Thời lượng">
            <span className="tnum font-mono text-[12px]">
              {t.status === 'live' && t.liveSince ? (
                duration(now - t.liveSince)
              ) : (
                <span className="text-ink-3">—</span>
              )}
            </span>
          </Row>
          <Row label="Mã phiên">
            <span className="tnum">#{status.sessionId}</span>
          </Row>
        </dl>
      </Card>
    </div>
  );
}
