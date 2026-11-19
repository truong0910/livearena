import { useState, type FormEvent } from 'react';
import type { HubStatus, SimulateRequest } from '@livearena/shared';
import { api, errorMessage } from '../api';
import { Button, Card, ErrorBox, Toggle, inputCls } from '../components/ui';

const GROUPS: { title: string; items: { label: string; req: SimulateRequest }[] }[] = [
  {
    title: 'Bình luận',
    items: [
      { label: 'Bình luận', req: { kind: 'chat' } },
      { label: 'Bình luận !nhay', req: { kind: 'chat', text: '!nhay' } },
    ],
  },
  {
    title: 'Tương tác',
    items: [
      { label: 'Like ×10', req: { kind: 'like', count: 10 } },
      { label: 'Like ×100', req: { kind: 'like', count: 100 } },
      { label: 'Follow', req: { kind: 'follow' } },
      { label: 'Share', req: { kind: 'share' } },
      { label: 'Vào phòng', req: { kind: 'member' } },
    ],
  },
  {
    title: 'Quà',
    items: [
      { label: 'Tặng Rose', req: { kind: 'gift' } },
      { label: 'Combo Rose ×50', req: { kind: 'combo', count: 50 } },
      { label: 'Tặng quà lớn', req: { kind: 'bigGift' } },
    ],
  },
  {
    title: 'Kéo Co',
    items: [
      { label: 'Bình luận 1 (Đỏ)', req: { kind: 'chat', text: '1' } },
      { label: 'Bình luận 2 (Xanh)', req: { kind: 'chat', text: '2' } },
    ],
  },
];

export function SimulatorPage({ status, onStatus }: { status: HubStatus; onStatus: (s: HubStatus) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [rate, setRate] = useState(status.simulator.ratePerSec);

  const send = async (key: string, req: SimulateRequest) => {
    setBusy(key);
    setError(null);
    try {
      await api('/api/simulate', { body: req });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const setAuto = async (enabled: boolean, ratePerSec = rate) => {
    setBusy('auto');
    setError(null);
    try {
      onStatus(await api<HubStatus>('/api/simulate/auto', { body: { enabled, ratePerSec } }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const sendChat = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    void send('text', { kind: 'chat', text }).then(() => setText(''));
  };

  return (
    <div className="space-y-4">
      <ErrorBox message={error} />
      <Card title="Bắn sự kiện giả">
        <p className="mb-4 max-w-[70ch] text-[13px] text-ink-3">
          Sự kiện giả đi qua đúng đường xử lý như sự kiện thật (luật chơi, hàng đợi, overlay) và có thể dùng
          song song khi đang live.
        </p>
        <div className="space-y-3">
          {GROUPS.map((g) => (
            <div key={g.title} className="grid gap-2 sm:grid-cols-[96px_1fr] sm:items-center">
              <span className="text-[12px] font-medium text-ink-3">{g.title}</span>
              <div className="flex flex-wrap gap-2">
                {g.items.map((b) => (
                  <Button key={b.label} loading={busy === b.label} onClick={() => void send(b.label, b.req)}>
                    {b.label}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={sendChat} className="mt-5 flex gap-2 border-t border-line pt-4">
          <input
            className={inputCls}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={300}
            placeholder="Nội dung bình luận tự gõ…"
            aria-label="Nội dung bình luận"
          />
          <Button type="submit" variant="primary" loading={busy === 'text'} disabled={!text.trim()}>
            Gửi
          </Button>
        </form>
      </Card>

      <Card title="Chế độ tự động">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Toggle
            checked={status.simulator.auto}
            disabled={busy === 'auto'}
            onChange={(v) => void setAuto(v)}
            label={status.simulator.auto ? 'Đang chạy' : 'Tắt'}
          />
          <label className="flex flex-1 items-center gap-3 text-[13px] text-ink-2">
            Tần suất
            <input
              type="range"
              min={0.5}
              max={20}
              step={0.5}
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
              onPointerUp={() => status.simulator.auto && void setAuto(true, rate)}
              onKeyUp={() => status.simulator.auto && void setAuto(true, rate)}
              className="flex-1"
            />
            <span className="tnum w-28 text-right text-ink">{rate} sự kiện/giây</span>
          </label>
        </div>
      </Card>
    </div>
  );
}
