import { useState } from 'react';
import type { HubStatus } from '@livearena/shared';
import { api, errorMessage, type GameInfo } from '../api';
import { Button, Card, ErrorBox, Tag, Toggle } from '../components/ui';
import { IconCopy, IconExternal, IconRefresh } from '../components/icons';

interface Opts {
  transparent: boolean;
  debug: boolean;
  sound: boolean;
  chat: boolean;
}

function overlayUrl(game: GameInfo, token: string, o: Opts): string {
  const q = new URLSearchParams({ token });
  if (o.transparent !== game.transparentByDefault) q.set('transparent', o.transparent ? '1' : '0');
  if (o.debug) q.set('debug', '1');
  if (o.sound) q.set('sound', '1');
  if (!o.chat) q.set('chat', '0');
  return `${location.origin}/overlay/${game.id}/?${q.toString()}`;
}

function GameCard({ game, token, connected }: { game: GameInfo; token: string; connected: number }) {
  const [o, setO] = useState<Opts>({
    transparent: game.transparentByDefault,
    debug: false,
    sound: false,
    chat: true,
  });
  const [copied, setCopied] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const url = overlayUrl(game, token, o);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt('Copy URL overlay:', url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Card
      title={
        <span className="flex items-center gap-2.5">
          {game.name}
          <Tag tone={connected ? 'neutral' : 'quiet'}>{connected ? `${connected} đang mở` : 'Chưa mở'}</Tag>
        </span>
      }
    >
      <div className="flex flex-col gap-5 lg:flex-row">
        <div className="min-w-0 flex-1 space-y-4">
          <p className="text-[13px] text-ink-3">{game.description}</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Toggle
              checked={o.transparent}
              onChange={(v) => setO({ ...o, transparent: v })}
              label="Nền trong suốt"
            />
            <Toggle checked={o.sound} onChange={(v) => setO({ ...o, sound: v })} label="Âm thanh" />
            <Toggle checked={o.debug} onChange={(v) => setO({ ...o, debug: v })} label="Hiện FPS" />
            {game.id === 'alerts' && (
              <Toggle checked={o.chat} onChange={(v) => setO({ ...o, chat: v })} label="Bình luận bay" />
            )}
          </div>
          <div className="flex gap-2">
            <input
              readOnly
              value={url}
              className="h-8 min-w-0 flex-1 rounded-ctl border border-line bg-bg px-2.5 font-mono text-[11px] text-ink-2"
              aria-label={`URL overlay ${game.name}`}
              onFocus={(e) => e.target.select()}
            />
            <Button variant="primary" onClick={() => void copy()}>
              <IconCopy />
              {copied ? 'Đã copy' : 'Copy URL'}
            </Button>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button variant="ghost" onClick={() => window.open(url, '_blank', 'noopener')}>
              <IconExternal />
              Mở tab mới
            </Button>
            <Button variant="ghost" onClick={() => setPreviewKey((k) => k + 1)}>
              <IconRefresh />
              Tải lại xem trước
            </Button>
          </div>
        </div>
        <figure className="mx-auto w-[171px] shrink-0">
          <div className="relative aspect-[9/16] overflow-hidden rounded-ctl border border-line bg-bg">
            <iframe
              key={previewKey}
              title={`Xem trước ${game.name}`}
              src={url}
              // Cùng color-scheme với trang overlay để Chrome không vẽ nền trắng sau overlay trong suốt.
              style={{ colorScheme: 'light' }}
              className="absolute top-0 left-0 h-[1920px] w-[1080px] origin-top-left scale-[0.1583] border-0"
            />
          </div>
          <figcaption className="mt-1.5 text-center text-[11px] text-ink-3">Xem trước 1080×1920</figcaption>
        </figure>
      </div>
    </Card>
  );
}

export function OverlayPage({
  games,
  overlayToken,
  status,
  onTokenChange,
}: {
  games: GameInfo[];
  overlayToken: string;
  status: HubStatus;
  onTokenChange: (t: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rotate = async () => {
    const ok = window.confirm(
      'Đổi token sẽ làm mọi overlay đang mở (OBS, LIVE Studio) ngừng hoạt động cho tới khi bạn dán URL mới. Tiếp tục?',
    );
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      onTokenChange((await api<{ overlayToken: string }>('/api/token/rotate', { body: {} })).overlayToken);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Thêm overlay vào phần mềm live"
        actions={
          <Button variant="danger" loading={busy} onClick={() => void rotate()}>
            Đổi token
          </Button>
        }
      >
        <ErrorBox message={error} />
        <dl className="grid gap-x-8 gap-y-3 text-[13px] md:grid-cols-3">
          <div>
            <dt className="font-medium text-ink">OBS</dt>
            <dd className="mt-0.5 text-ink-2">
              Sources → Browser → dán URL. Width 1080, Height 1920, FPS 60. Tắt “Shutdown source when not
              visible”.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-ink">TikTok LIVE Studio</dt>
            <dd className="mt-0.5 text-ink-2">
              Thêm nguồn → Link (hoặc Web) → dán URL → kéo vừa khung dọc 9:16.
            </dd>
          </div>
          <div>
            <dt className="font-medium text-ink">Bảo mật</dt>
            <dd className="mt-0.5 text-ink-2">Không chia sẻ URL công khai. Lỡ lộ thì bấm “Đổi token”.</dd>
          </div>
        </dl>
      </Card>
      {games.map((g) => (
        <GameCard key={g.id} game={g} token={overlayToken} connected={status.overlays[g.id] ?? 0} />
      ))}
    </div>
  );
}
