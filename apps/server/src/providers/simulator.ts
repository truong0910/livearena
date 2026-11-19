import type { LiveEvent, LiveUser, ProviderStatus, SimulateRequest } from '@livearena/shared';
import { Emitter, type EventHandler, type EventProvider } from './types';
import { GiftStreakTracker } from './tiktok/giftStreak';
import { normalize } from './tiktok/normalize';

const NAMES = [
  'Mèo Mập',
  'Bánh Bao',
  'Trà Sữa',
  'Cún Con',
  'Gấu Trúc',
  'Hạt Tiêu',
  'Kẹo Dẻo',
  'Bắp Rang',
  'Sóc Nâu',
  'Cà Rốt',
  'Mít Ướt',
  'Nấm Lùn',
  'Dưa Hấu',
  'Bơ Sáp',
  'Chuối Chiên',
  'Xoài Non',
  'Rau Má',
  'Ốc Sên',
  'Thỏ Ngọc',
  'Cá Viên',
  'Bông Gòn',
  'Mây Trắng',
  'Sao Băng',
  'Gió Lốc',
  'Sấm Sét',
  'Lá Me',
  'Hoa Sữa',
  'Bé Na',
  'Tí Hon',
  'Siêu Nhân',
  'Ninja Lead',
  'Phô Mai',
  'Kem Que',
  'Bánh Flan',
  'Cốm Xanh',
  'Me Chua',
  'Ổi Hồng',
  'Nhãn Lồng',
  'Vải Thiều',
  'Khoai Lang',
] as const;

const CHATS = [
  'Xin chào cả nhà!',
  '!nhay',
  'Hay quá ạ',
  '!nhay đi nào',
  'Thả tim nào mọi người',
  'Chào idol',
  'Quẩy lên!',
  'Nhạc hay quá',
  '!nhay !nhay',
  'Hello từ Hà Nội',
  'Sài Gòn có ai không',
  'Tuyệt vời',
] as const;

const SIM_USERS = 200;

/** Danh mục quà giả lập (giá trị kim cương tham khảo). */
export const SIM_GIFTS = {
  rose: { id: 5655, name: 'Rose', diamonds: 1 },
  heart: { id: 5487, name: 'Finger Heart', diamonds: 5 },
  donut: { id: 5879, name: 'Doughnut', diamonds: 30 },
  galaxy: { id: 11046, name: 'Galaxy', diamonds: 1000 },
  lion: { id: 6369, name: 'Lion', diamonds: 29999 },
} as const;

export class SimulatorProvider implements EventProvider {
  readonly name = 'simulator' as const;
  private readonly emitter = new Emitter();
  private readonly streaks = new GiftStreakTracker((e) => this.emitter.emit(e));
  private seq = 0;
  private autoTimer: ReturnType<typeof setInterval> | null = null;
  ratePerSec = 2;

  constructor(
    private readonly random: () => number = Math.random,
    private readonly now: () => number = Date.now,
  ) {}

  async connect(): Promise<void> {}

  async disconnect(): Promise<void> {
    this.setAuto(false);
  }

  on(handler: EventHandler): () => void {
    return this.emitter.on(handler);
  }

  status(): ProviderStatus {
    return 'live';
  }

  get auto(): boolean {
    return this.autoTimer !== null;
  }

  setAuto(enabled: boolean, ratePerSec = this.ratePerSec): void {
    if (this.autoTimer) clearInterval(this.autoTimer);
    this.autoTimer = null;
    this.ratePerSec = ratePerSec;
    if (enabled) this.autoTimer = setInterval(() => this.randomEvent(), Math.max(20, 1000 / ratePerSec));
  }

  private pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.random() * arr.length)]!;
  }

  /** 200 người xem giả (đủ để thử sàn đầy 150 nhân vật). */
  user(): LiveUser {
    const i = Math.floor(this.random() * SIM_USERS);
    const base = NAMES[i % NAMES.length]!;
    const nickname = i < NAMES.length ? base : `${base} ${Math.floor(i / NAMES.length) + 1}`;
    return { id: `sim_${i}`, uniqueId: `sim.user${i}`, nickname };
  }

  private base() {
    return { id: `sim:${this.now()}:${this.seq++}`, ts: this.now(), source: 'simulator' as const };
  }

  private gift(user: LiveUser, g: (typeof SIM_GIFTS)[keyof typeof SIM_GIFTS], count = 1): LiveEvent {
    return {
      type: 'gift',
      ...this.base(),
      user,
      giftId: g.id,
      giftName: g.name,
      diamonds: g.diamonds * count,
      count,
    };
  }

  simulate(req: SimulateRequest): void {
    const user = this.user();
    switch (req.kind) {
      case 'chat':
        this.emitter.emit({ type: 'chat', ...this.base(), user, text: req.text?.trim() || this.pick(CHATS) });
        return;
      case 'like':
        this.emitter.emit({ type: 'like', ...this.base(), user, count: req.count ?? 10 });
        return;
      case 'gift':
        this.emitter.emit(this.gift(user, SIM_GIFTS.rose, req.count ?? 1));
        return;
      case 'bigGift':
        this.emitter.emit(this.gift(user, this.random() < 0.7 ? SIM_GIFTS.galaxy : SIM_GIFTS.lion));
        return;
      case 'combo':
        this.combo(user, req.count ?? 50);
        return;
      case 'follow':
      case 'share':
      case 'member':
        this.emitter.emit({ type: req.kind, ...this.base(), user });
        return;
    }
  }

  /**
   * Giả lập combo y như TikTok: N cập nhật repeatEnd=0 rồi 1 cập nhật repeatEnd=1,
   * đi qua cùng normalizer + GiftStreakTracker của TikTokProvider → chỉ ra đúng 1 event.
   */
  private combo(user: LiveUser, count: number): void {
    const groupId = String(this.seq++);
    const raw = (n: number, end: boolean) => ({
      common: { msgId: `simcombo:${groupId}:${n}:${end ? 1 : 0}`, createTime: String(this.now()) },
      user: { id: user.id, displayId: user.uniqueId, nickname: user.nickname },
      giftId: String(SIM_GIFTS.rose.id),
      repeatCount: n,
      repeatEnd: end ? 1 : 0,
      groupId,
      gift: {
        id: String(SIM_GIFTS.rose.id),
        name: SIM_GIFTS.rose.name,
        diamondCount: SIM_GIFTS.rose.diamonds,
        type: 1,
      },
    });
    for (let n = 1; n <= count; n++) this.pushRaw(raw(n, false));
    this.pushRaw(raw(count, true));
  }

  private pushRaw(data: unknown): void {
    const n = normalize('gift', data, this.now(), 'simulator');
    if (n?.kind === 'gift') this.streaks.push(n.update);
  }

  private randomEvent(): void {
    const r = this.random();
    if (r < 0.5) this.simulate({ kind: 'chat' });
    else if (r < 0.8) this.simulate({ kind: 'like', count: 1 + Math.floor(this.random() * 15) });
    else if (r < 0.87) this.simulate({ kind: 'gift', count: 1 + Math.floor(this.random() * 5) });
    else if (r < 0.89) this.simulate({ kind: 'bigGift' });
    else if (r < 0.94) this.simulate({ kind: 'follow' });
    else if (r < 0.97) this.simulate({ kind: 'share' });
    else this.simulate({ kind: 'member' });
  }
}
