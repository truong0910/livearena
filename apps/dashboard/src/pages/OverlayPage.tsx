import { useState } from 'react';
import type { HubStatus } from '@livearena/shared';
import { api, errorMessage, type GameInfo } from '../api';
import { Button, Card, ErrorBox, Toggle } from '../components/ui';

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
  const [o, setO] = useState<Opts>({ transparent: game.transparentByDefault, debug: false, sound: false, chat: true });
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
        <span className="flex items-center gap-2">
          {game.name}
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${connected ? 'bg-emerald-800 text-emerald-100' : 'bg-zinc-800 text-zinc-400'}`}
          >
            {connected} đang mở
          </span>
        </span>
      }
    >
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="min-w-0 flex-1 space-y-3">
          <p className="text-sm text-zinc-400">{game.description}</p>
          <div className="flex flex-wrap gap-4">
            <Toggle checked={o.transparent} onChange={(v) => setO({ ...o, transparent: v })} label="Nền trong suốt" />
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
              className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs"
              aria-label={`URL overlay ${game.name}`}
              onFocus={(e) => e.target.select()}
            />
            <Button variant="primary" onClick={() => void copy()}>
              {copied ? 'Đã copy ✓' : 'Copy URL'}
            </Button>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => window.open(url, '_blank', 'noopener')}>
              Mở tab mới
            </Button>
            <Button variant="ghost" onClick={() => setPreviewKey((k) => k + 1)}>
              Tải lại xem trước
            </Button>
          </div>
        </div>
        <div className="mx-auto w-[180px] shrink-0">
          <div className="relative aspect-[9/16] overflow-hidden rounded-xl border border-zinc-700 bg-zinc-800">
            <iframe
              key={previewKey}
              title={`Xem trước ${game.name}`}
              src={url}
              className="absolute top-0 left-0 h-[1920px] w-[1080px] origin-top-left scale-[0.1667] border-0"
            />
          </div>
        </div>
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
        title="Overlay"
        actions={
          <Button variant="danger" loading={busy} onClick={() => void rotate()}>
            Đổi token
          </Button>
        }
      >
        <ErrorBox message={error} />
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-zinc-300">
          <li>
            <b>OBS:</b> Sources → <i>+</i> → Browser → dán URL → Width <b>1080</b>, Height <b>1920</b>, FPS <b>60</b>.
            Tắt “Shutdown source when not visible”.
          </li>
          <li>
            <b>TikTok LIVE Studio:</b> Thêm nguồn → <i>Link</i> (hoặc <i>Web</i>) → dán URL → kéo cho vừa khung dọc 9:16.
          </li>
          <li>Không chia sẻ URL overlay công khai. Nếu lỡ lộ, bấm “Đổi token”.</li>
        </ol>
      </Card>
      {games.map((g) => (
        <GameCard key={g.id} game={g} token={overlayToken} connected={status.overlays[g.id] ?? 0} />
      ))}
    </div>
  );
}
