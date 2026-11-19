import { useState } from 'react';
import { Settings } from '@livearena/shared';
import { api, errorMessage } from '../api';
import { Button, Card, ErrorBox, Toggle, inputCls } from '../components/ui';

type NumericKey = Exclude<keyof Settings, 'bannedWords' | 'eventLog'>;

const FIELDS: { key: NumericKey; label: string; hint: string }[] = [
  { key: 'maxPlayers', label: 'Số nhân vật tối đa', hint: 'Khi đầy, người ít tương tác nhất rời sàn' },
  { key: 'idleTimeoutSec', label: 'Rời sàn sau (giây)', hint: 'Không tương tác quá thời gian này sẽ mờ dần rồi rời sàn' },
  { key: 'energyMax', label: 'Năng lượng để BÙNG NỔ', hint: 'Tổng like cần để đầy thanh' },
  { key: 'boomSeconds', label: 'Thời gian BÙNG NỔ (giây)', hint: '' },
  { key: 'maxActionsPerSec', label: 'Action tối đa / giây', hint: 'Giới hạn để overlay không bị quá tải' },
  { key: 'maxRetries', label: 'Số lần tự kết nối lại', hint: 'Khi mất kết nối TikTok' },
];

export function SettingsCard({ settings, onSaved }: { settings: Settings; onSaved: (s: Settings) => void }) {
  const [form, setForm] = useState<Settings>(settings);
  const [banned, setBanned] = useState(settings.bannedWords.join('\n'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    const bannedWords = [
      ...new Set(
        banned
          .split(/[\n,]/)
          .map((w) => w.trim())
          .filter(Boolean),
      ),
    ];
    const parsed = Settings.safeParse({ ...form, bannedWords });
    if (!parsed.success) {
      setError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(' · '));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const s = await api<Settings>('/api/settings', { method: 'PUT', body: parsed.data });
      onSaved(s);
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Cài đặt chung & bộ lọc từ"
      actions={
        <Button variant="primary" loading={busy} onClick={() => void save()}>
          {saved ? 'Đã lưu ✓' : 'Lưu cài đặt'}
        </Button>
      }
    >
      <ErrorBox message={error} />
      <div className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="text-sm">
            <span className="font-semibold">{f.label}</span>
            <input
              type="number"
              className={`${inputCls} mt-1`}
              value={form[f.key]}
              onChange={(e) => {
                setForm({ ...form, [f.key]: Number(e.target.value) });
                setSaved(false);
              }}
            />
            {f.hint && <span className="mt-1 block text-xs text-zinc-500">{f.hint}</span>}
          </label>
        ))}
      </div>
      <label className="mt-4 block text-sm">
        <span className="font-semibold">Từ cấm</span>
        <span className="ml-2 text-xs text-zinc-500">
          mỗi dòng một từ — bình luận chứa từ này sẽ không hiện trên overlay
        </span>
        <textarea
          className={`${inputCls} mt-1 h-28`}
          value={banned}
          onChange={(e) => {
            setBanned(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      <div className="mt-3">
        <Toggle
          checked={form.eventLog}
          onChange={(eventLog) => {
            setForm({ ...form, eventLog });
            setSaved(false);
          }}
          label="Lưu nhật ký sự kiện (tự xóa sau 7 ngày)"
        />
      </div>
    </Card>
  );
}
