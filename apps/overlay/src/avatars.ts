import { Texture } from 'pixi.js';

const MAX_ENTRIES = 600;

/**
 * Nạp ảnh qua proxy /img của server (cùng origin → không lỗi CORS khi đưa vào WebGL),
 * giải mã thành ImageBitmap thu nhỏ và cache texture. Lỗi → null (game tự vẽ avatar mặc định).
 */
export class AvatarCache {
  private readonly cache = new Map<string, Promise<Texture | null>>();

  constructor(private readonly size = 128) {}

  get(url: string | undefined): Promise<Texture | null> {
    if (!url) return Promise.resolve(null);
    const hit = this.cache.get(url);
    if (hit) return hit;
    if (this.cache.size >= MAX_ENTRIES) this.cache.delete(this.cache.keys().next().value!);
    const p = this.load(url);
    this.cache.set(url, p);
    return p;
  }

  private async load(url: string): Promise<Texture | null> {
    try {
      const res = await fetch(`/img?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) return null;
      const bitmap = await createImageBitmap(await res.blob(), {
        resizeWidth: this.size,
        resizeHeight: this.size,
        resizeQuality: 'medium',
      });
      return Texture.from(bitmap);
    } catch {
      return null;
    }
  }
}
