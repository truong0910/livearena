import { useState } from 'react';
import { Settings } from '@livearena/shared';
import { api, errorMessage } from '../api';
import { Button, Card, ErrorBox, Toggle, fieldLabelCls, inputCls } from '../components/ui';

type NumericKey = Exclude<keyof Settings, 'bannedWords' | 'eventLog'>;

const FIELDS: { key: NumericKey; label: string; hint: string }[] = [
  { key: 'maxPlayers', label: 'Số nhân vật tối đa', hint: 'Khi đầy, người ít tương tác nhất rời sàn.' },
  {
    key: 'idleTimeoutSec',
    label: 'Rời sàn sau (giây)',
    hint: 'Không tương tác quá lâu sẽ mờ dần rồi rời sàn.',
  },
  { key: 'energyMax', label: 'Năng lượng để bùng nổ', hint: 'Tổng like cần để đầy thanh.' },
  { key: 'boomSeconds', label: 'Thời gian bùng nổ (giây)', hint: '' },
  { key: 'maxActionsPerSec', label: 'Action tối đa mỗi giây', hint: 'Giới hạn để overlay không quá tải.' },
  { key: 'maxRetries', label: 'Số lần tự kết nối lại', hint: 'Khi mất kết nối TikTok.' },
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
      title="Cài đặt chung và bộ lọc từ"
      actions={
        <Button variant="primary" loading={busy} onClick={() => void save()}>
          {saved ? 'Đã lưu' : 'Lưu cài đặt'}
        </Button>
      }
    >
      <ErrorBox message={error} />
      <div className="mt-1 grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="block space-y-1.5">
            <span className={fieldLabelCls}>{f.label}</span>
            <input
              type="number"
              className={`${inputCls} tnum`}
              value={form[f.key]}
              onChange={(e) => {
                setForm({ ...form, [f.key]: Number(e.target.value) });
                setSaved(false);
              }}
            />
            {f.hint && <span className="block text-[12px] text-ink-3">{f.hint}</span>}
          </label>
        ))}
      </div>
      <label className="mt-5 block space-y-1.5 border-t border-line pt-4">
        <span className={fieldLabelCls}>Từ cấm</span>
        <span className="block text-[12px] text-ink-3">
          Mỗi dòng một từ. Bình luận chứa từ này vẫn hiện trong luồng sự kiện nhưng không lên overlay.
        </span>
        <textarea
          className={`${inputCls} !h-28 py-2`}
          value={banned}
          onChange={(e) => {
            setBanned(e.target.value);
            setSaved(false);
          }}
        />
      </label>
      <div className="mt-4">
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
