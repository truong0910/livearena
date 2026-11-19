import { useEffect, useState } from 'react';
import { RuleSet, type Rule, type RuleActionName, type Settings } from '@livearena/shared';
import { api, errorMessage, type GameInfo } from '../api';
import { Button, Card, EmptyState, ErrorBox, Toggle, inputCls } from '../components/ui';
import { RuleRow, defaultDo } from './RuleRow';
import { SettingsCard } from './SettingsCard';

function validate(rules: unknown): { ok: true; rules: RuleSet } | { ok: false; error: string } {
  const r = RuleSet.safeParse(rules);
  if (r.success) return { ok: true, rules: r.data };
  return {
    ok: false,
    error: r.error.issues.map((i) => `Luật #${Number(i.path[0] ?? 0) + 1}: ${i.message}`).join(' · '),
  };
}

export function RulesPage({
  games,
  settings,
  onSettings,
}: {
  games: GameInfo[];
  settings: Settings;
  onSettings: (s: Settings) => void;
}) {
  const [game, setGame] = useState(games[0]?.id ?? 'dance-floor');
  const [all, setAll] = useState<Record<string, Rule[]> | null>(null);
  const [draft, setDraft] = useState<Rule[]>([]);
  const [dirty, setDirty] = useState(false);
  const [jsonMode, setJsonMode] = useState(false);
  const [json, setJson] = useState('');
  const [busy, setBusy] = useState<'save' | 'reset' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const info = games.find((g) => g.id === game);
  const actions = (info?.supportedActions ?? []) as RuleActionName[];

  useEffect(() => {
    api<Record<string, Rule[]>>('/api/rules')
      .then(setAll)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);

  useEffect(() => {
    const rules = all?.[game] ?? [];
    setDraft(rules);
    setJson(JSON.stringify(rules, null, 2));
    setDirty(false);
  }, [all, game]);

  const update = (rules: Rule[]) => {
    setDraft(rules);
    setJson(JSON.stringify(rules, null, 2));
    setDirty(true);
    setSaved(false);
  };

  const save = async () => {
    let source: unknown = draft;
    if (jsonMode) {
      try {
        source = JSON.parse(json);
      } catch {
        setError('JSON không hợp lệ (kiểm tra dấu phẩy, ngoặc).');
        return;
      }
    }
    const v = validate(source);
    if (!v.ok) {
      setError(v.error);
      return;
    }
    setBusy('save');
    setError(null);
    try {
      const rules = await api<Rule[]>(`/api/rules/${game}`, { method: 'PUT', body: v.rules });
      setAll((prev) => ({ ...prev, [game]: rules }));
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const reset = async () => {
    if (!window.confirm('Khôi phục luật mặc định cho game này? Luật hiện tại sẽ bị thay thế.')) return;
    setBusy('reset');
    setError(null);
    try {
      const rules = await api<Rule[]>(`/api/rules/${game}/reset`, { body: {} });
      setAll((prev) => ({ ...prev, [game]: rules }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Luật chơi"
        actions={
          <>
            <Toggle checked={jsonMode} onChange={setJsonMode} label="Xem JSON (nâng cao)" />
            <Button onClick={() => void reset()} loading={busy === 'reset'}>
              Khôi phục mặc định
            </Button>
            <Button variant="primary" onClick={() => void save()} loading={busy === 'save'} disabled={!dirty}>
              {saved && !dirty ? 'Đã lưu ✓' : 'Lưu luật'}
            </Button>
          </>
        }
      >
        <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Chọn game">
          {games.map((g) => (
            <button
              key={g.id}
              role="tab"
              aria-selected={g.id === game}
              onClick={() => setGame(g.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                g.id === game ? 'bg-pink-600 text-white' : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {g.name}
            </button>
          ))}
        </div>
        <ErrorBox message={error} />
        {!all && !error && <p className="text-sm text-zinc-400">Đang tải luật…</p>}
        {all && jsonMode && (
          <textarea
            className={`${inputCls} mt-2 h-96 font-mono text-xs`}
            value={json}
            spellCheck={false}
            onChange={(e) => {
              setJson(e.target.value);
              setDirty(true);
              setSaved(false);
            }}
            aria-label="Luật dạng JSON"
          />
        )}
        {all && !jsonMode && (
          <div className="mt-2 space-y-2">
            {draft.length === 0 && <EmptyState title="Chưa có luật" hint="Thêm luật để sự kiện tác động lên game." />}
            {draft.map((r, i) => (
              <RuleRow
                key={i}
                rule={r}
                actions={actions}
                onChange={(nr) => update(draft.map((x, j) => (j === i ? nr : x)))}
                onDelete={() => update(draft.filter((_, j) => j !== i))}
              />
            ))}
            <Button
              variant="ghost"
              disabled={!actions.length}
              onClick={() =>
                update([...draft, { enabled: true, when: { type: 'chat' }, do: defaultDo(actions[0]!), cooldownSec: 0 }])
              }
            >
              + Thêm luật
            </Button>
          </div>
        )}
      </Card>
      <SettingsCard settings={settings} onSaved={onSettings} />
    </div>
  );
}
