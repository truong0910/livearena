import { useCallback, useEffect, useState } from 'react';
import { api, errorMessage, getToken, type AppState } from './api';
import { useLive } from './useLive';
import { Button, ErrorBox, StatusBadge } from './components/ui';
import { ConnectPage } from './pages/ConnectPage';
import { EventsPage } from './pages/EventsPage';
import { SimulatorPage } from './pages/SimulatorPage';
import { RulesPage } from './pages/RulesPage';
import { OverlayPage } from './pages/OverlayPage';
import { LeaderboardPage } from './pages/LeaderboardPage';

const TABS = [
  { id: 'connect', label: 'Kết nối', icon: '📡' },
  { id: 'events', label: 'Sự kiện', icon: '💬' },
  { id: 'simulator', label: 'Giả lập', icon: '🧪' },
  { id: 'rules', label: 'Luật chơi', icon: '⚙️' },
  { id: 'overlay', label: 'Overlay', icon: '🖥️' },
  { id: 'leaderboard', label: 'Bảng xếp hạng', icon: '🏆' },
] as const;
type TabId = (typeof TABS)[number]['id'];

function initialTab(): TabId {
  const h = location.hash.slice(1);
  return TABS.find((t) => t.id === h)?.id ?? 'connect';
}

export function App() {
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<AppState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabId>(initialTab);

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

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-950/90 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-gradient-to-br from-pink-500 to-violet-600 px-2 py-1 text-sm font-black">LA</span>
          <h1 className="text-lg font-black tracking-tight">LiveArena</h1>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="flex items-center gap-1.5 text-zinc-400" title="Kết nối giữa dashboard và server">
            <span className={`h-2 w-2 rounded-full ${live.connected ? 'bg-emerald-400' : 'animate-pulse bg-red-500'}`} />
            {live.connected ? 'Server OK' : 'Mất kết nối server'}
          </span>
          {status && <StatusBadge status={status.tiktok.status} />}
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 md:flex-row">
        <nav aria-label="Màn hình" className="flex gap-1 overflow-x-auto md:w-52 md:flex-col md:overflow-visible">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold transition ${
                tab === t.id ? 'bg-pink-600 text-white' : 'text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <span aria-hidden>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>

        <main className="min-w-0 flex-1 space-y-4">
          {loading && !state && (
            <div className="flex items-center gap-3 p-8 text-zinc-400">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-pink-500 border-t-transparent" />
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
