import { useCallback, useEffect, useState, type ComponentType, type SVGProps } from 'react';
import type { HubStatus } from '@livearena/shared';
import { api, errorMessage, getToken, type AppState } from './api';
import { useLive } from './useLive';
import { Button, ErrorBox, StatusBadge } from './components/ui';
import { IconFeed, IconFlask, IconMonitor, IconRank, IconSignal, IconSliders } from './components/icons';
import { ConnectPage } from './pages/ConnectPage';
import { EventsPage } from './pages/EventsPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { RulesPage } from './pages/RulesPage';
import { OverlayPage } from './pages/OverlayPage';
import { LeaderboardPage } from './pages/LeaderboardPage';

const TABS: readonly { id: string; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { id: 'connect', label: 'Kết nối', Icon: IconSignal },
  { id: 'events', label: 'Sự kiện', Icon: IconFeed },
  { id: 'simulator', label: 'Giả lập', Icon: IconFlask },
  { id: 'rules', label: 'Luật chơi', Icon: IconSliders },
  { id: 'overlay', label: 'Overlay', Icon: IconMonitor },
  { id: 'leaderboard', label: 'Bảng xếp hạng', Icon: IconRank },
];

function initialTab(): string {
  const h = location.hash.slice(1);
  return TABS.find((t) => t.id === h)?.id ?? 'connect';
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h > 0 ? `${h}:` : ''}${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Dải trạng thái phát sóng luôn hiện ở đầu mọi màn. */
function OnAirStrip({ status }: { status: HubStatus }) {
  const t = status.tiktok;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (t.status !== 'live') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [t.status]);
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px]">
      <StatusBadge status={t.status} />
      {t.username && <span className="text-ink">@{t.username}</span>}
      {t.viewerCount !== undefined && (
        <span className="text-ink-2">
          <span className="tnum font-medium text-ink">{t.viewerCount.toLocaleString('vi-VN')}</span> người xem
        </span>
      )}
      {t.status === 'live' && t.liveSince && (
        <span className="tnum font-mono text-[12px] text-ink-2">{clock(now - t.liveSince)}</span>
      )}
    </div>
  );
}

export function App() {
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<AppState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(initialTab);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setToken(await getToken());
      setState(await api<AppState>('/api/state'));
    } catch (e) {
      setLoadError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    history.replaceState(null, '', `#${tab}`);
  }, [tab]);

  useEffect(() => {
    const onHash = () => setTab(initialTab());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const live = useLive(token);
  const status = live.status ?? state?.status ?? null;
  const isLive = status?.tiktok.status === 'live';
  const current = TABS.find((t) => t.id === tab) ?? TABS[0]!;

  return (
    <div className="min-h-screen md:grid md:grid-cols-[208px_1fr]">
      <aside className="border-b border-line bg-panel md:sticky md:top-0 md:flex md:h-screen md:flex-col md:border-r md:border-b-0">
        <div className="flex h-12 items-center gap-2 px-4 md:h-14">
          <span
            className={`h-2 w-2 rounded-full transition-colors duration-300 ${isLive ? 'bg-tally' : 'bg-line-strong'}`}
            title={isLive ? 'Đang live' : 'Chưa live'}
            aria-hidden
          />
          <h1 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">LiveArena</h1>
        </div>
        <nav
          aria-label="Màn hình"
          className="flex gap-0.5 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible md:pb-0"
        >
          {TABS.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex h-8 shrink-0 items-center gap-2.5 rounded-ctl px-2.5 text-left text-[13px] transition-colors ${
                  active ? 'bg-raised font-medium text-ink' : 'text-ink-2 hover:bg-raised/60 hover:text-ink'
                }`}
              >
                <Icon className={active ? 'text-ink' : 'text-ink-3'} />
                {label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto hidden items-center gap-2 border-t border-line px-4 py-3 text-[12px] text-ink-3 md:flex">
          <span className={`h-1.5 w-1.5 rounded-full ${live.connected ? 'bg-ok' : 'bg-warn'}`} aria-hidden />
          {live.connected ? 'Server OK' : 'Mất kết nối server'}
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line px-5 py-2.5">
          <h2 className="text-[17px] font-semibold text-ink">{current.label}</h2>
          {status && <OnAirStrip status={status} />}
          {!live.connected && state && (
            <span className="text-[12px] text-warn md:hidden">Mất kết nối server</span>
          )}
        </header>

        <main className="max-w-6xl space-y-4 p-5">
          {loading && !state && (
            <div className="flex items-center gap-3 py-10 text-ink-2">
              <span className="h-4 w-4 animate-spin rounded-full border-[1.5px] border-ink-2 border-t-transparent" />
              Đang tải…
            </div>
          )}
          <ErrorBox message={loadError} onRetry={() => void load()} />
          {!state && !loading && !loadError && <Button onClick={() => void load()}>Tải lại</Button>}
          {state && status && (
            <>
              {tab === 'connect' && <ConnectPage status={status} onStatus={live.setStatus} />}
              {tab === 'events' && <EventsPage events={live.events} onClear={live.clearEvents} />}
              {tab === 'simulator' && <SimulatorPage status={status} onStatus={live.setStatus} />}
              {tab === 'rules' && (
                <RulesPage
                  games={state.games}
                  settings={state.settings}
                  onSettings={(s) => setState({ ...state, settings: s })}
                />
              )}
              {tab === 'overlay' && (
                <OverlayPage
                  games={state.games}
                  overlayToken={state.overlayToken}
                  status={status}
                  onTokenChange={(overlayToken) => setState({ ...state, overlayToken })}
                />
              )}
              {tab === 'leaderboard' && <LeaderboardPage sessionId={status.sessionId} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
