import type { Application } from 'pixi.js';

const STEPS = [1, 0.85, 0.7] as const;
/** Mục tiêu sản phẩm là ≥ 55fps (chừa biên); dưới ngưỡng này thì tính là một giây chậm. */
const LOW_FPS = 57;
/** Hạ bậc khi có ≥ 2 giây chậm trong 6 giây gần nhất (bắt được cả các đợt giật ngắt quãng khi mưa quà). */
const WINDOW = 6;
const SLOW_IN_WINDOW = 2;
const WARMUP_SECONDS = 4;

/**
 * Độ phân giải render thích ứng: canvas logic luôn 1080×1920, nhưng nếu GPU yếu (iGPU laptop)
 * không giữ nổi ~55fps thì giảm backbuffer từng bậc (1 → 0.85 → 0.7).
 * Chỉ giảm, không tăng lại, để không dao động qua lại. Tắt bằng ?quality=full.
 */
export function adaptiveQuality(app: Application, width: number, height: number): { level: () => number } {
  let step = 0;
  let elapsed = 0;
  let acc = 0;
  let frames = 0;
  let recent: boolean[] = [];
  app.ticker.add((t) => {
    // Đếm khung hình thật trong mỗi giây (ticker.FPS là giá trị làm mượt, có thể báo cao hơn thực tế).
    frames++;
    acc += t.deltaMS;
    if (acc < 1000) return;
    const fps = (frames * 1000) / acc;
    acc = 0;
    frames = 0;
    elapsed++;
    if (elapsed <= WARMUP_SECONDS || step >= STEPS.length - 1) return;
    recent.push(fps < LOW_FPS);
    if (recent.length > WINDOW) recent.shift();
    if (recent.filter(Boolean).length < SLOW_IN_WINDOW) return;
    recent = [];
    step++;
    app.renderer.resize(width, height, STEPS[step]);
    console.info(`[LiveArena] GPU chậm: giảm độ phân giải render còn ${Math.round(STEPS[step]! * 100)}%`);
  });
  return { level: () => STEPS[step]! };
}
