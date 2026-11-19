# LiveArena

Biến bình luận, quà, like, follow và share của buổi **TikTok LIVE** thành game tương tác hiện ngay trên live. LiveArena chạy trên máy của bạn: nhập username đang live trên Dashboard, dán URL overlay vào **OBS** hoặc **TikTok LIVE Studio**, khán giả bình luận là nhân vật của họ lên sàn nhảy.

- **Sàn Nhảy LIVE**: bình luận để lên sàn, gõ `!nhay` để nhảy, thả tim để BÙNG NỔ, tặng quà để bắn pháo hoa và được spotlight, top 3 người tặng có vương miện.
- **Thông báo**: thẻ thông báo quà / follow / share và bình luận bay ngang màn hình.
- **Kéo Co Đỏ – Xanh**: bình luận `1` vào đội Đỏ, `2` vào đội Xanh (thả tim mà chưa chọn thì được xếp vào đội ít người hơn); like và quà kéo dây, đội kéo lệch đủ xa thì thắng vòng.
- **Đua Tim**: bình luận để vào đường đua, like đẩy tim của mình tiến lên, quà tăng tốc; ai về đích trước thắng.
- **Vòng Quay May Mắn**: tặng quà để quay; ô trúng (hát 1 bài, chống đẩy 10 cái…) hiện kèm tên người tặng. Sửa các ô ở màn Luật chơi.
- **Giả lập**: thử mọi thứ khi chưa live, không cần TikTok.
- Luật chơi chỉnh bằng form, bảng xếp hạng theo phiên và tổng, lọc từ cấm.

> Chỉ **đọc** sự kiện từ TikTok, không gửi gì ngược lại và không cần đăng nhập TikTok.

## Yêu cầu hệ thống

- Windows 10/11, macOS hoặc Linux.
- [Node.js](https://nodejs.org) **22 LTS** (tối thiểu 20.19).
- [pnpm](https://pnpm.io) 10: sau khi cài Node, chạy `corepack enable` (hoặc `npm i -g pnpm`).
- OBS Studio 30+ hoặc TikTok LIVE Studio.
- Máy có card đồ họa rời chạy overlay ở 60 fps thoải mái; laptop chỉ có GPU tích hợp vẫn chạy được (overlay tự giảm độ phân giải render để giữ ~60 fps).

## Cài đặt (5 bước)

1. Tải mã nguồn: `git clone <đường-dẫn-repo> livearena` rồi `cd livearena` (hoặc tải file ZIP và giải nén).
2. Cài thư viện: `pnpm install`
3. (Tùy chọn) Tạo file cấu hình: copy `.env.example` thành `.env`. Để nguyên mặc định là chạy được.
4. Chạy: `pnpm dev`
5. Mở trình duyệt vào địa chỉ in trong cửa sổ lệnh: **http://localhost:5173**

Muốn chạy bản tối ưu (một cổng duy nhất, khởi động nhanh hơn): `pnpm build` rồi `pnpm start`, mở **http://localhost:4173**.

## Chạy thử bằng giả lập (không cần live)

1. Dashboard → **Overlay** → ở "Sàn Nhảy LIVE" bấm **Mở tab mới** (hoặc nhìn khung xem trước).
2. Dashboard → **Giả lập**:
   - **Bình luận** vài lần → nhân vật lên sàn.
   - **Bình luận !nhay** → nhân vật nhảy điệu đặc biệt.
   - **Like ×100** vài lần → thanh năng lượng đầy → BÙNG NỔ.
   - **Tặng quà lớn** → pháo hoa + spotlight + vương miện top 3.
   - **Combo Rose ×50** → overlay Thông báo hiện đúng một thẻ "×50".
   - Bật **Chế độ tự động** để có luồng sự kiện liên tục.
3. Mục **Sự kiện** hiện mọi sự kiện, phân biệt nguồn TikTok / Giả lập.

## Kết nối live thật

1. Bắt đầu live trên TikTok (điện thoại hoặc LIVE Studio).
2. Dashboard → **Kết nối** → nhập username (phần sau dấu `@`, hoặc dán cả link `tiktok.com/@ten/live`) → **Kết nối**.
3. Đèn trạng thái chuyển đỏ **ĐANG LIVE**, số người xem hiện ở đầu trang, sự kiện thật chạy trong mục Sự kiện sau vài giây.
4. Mất mạng → tự kết nối lại (chờ tăng dần 1 giây → 60 giây). Hết live → chuyển "Không live" và dừng thử lại.

Kết nối dùng sign server của Euler Stream (miễn phí, có giới hạn tần suất). Nếu hay gặp lỗi "giới hạn tần suất", tạo API key tại eulerstream.com rồi điền `SIGN_API_KEY=` trong `.env`.

## Thêm vào OBS / TikTok LIVE Studio

Copy URL ở màn **Overlay** rồi làm theo [docs/OBS_SETUP.md](docs/OBS_SETUP.md). Tóm tắt:

- **OBS**: Sources → **+** → **Browser** → dán URL → Width **1080**, Height **1920** → bật custom FPS **60** → **tắt** "Shutdown source when not visible".
- **TikTok LIVE Studio**: Thêm nguồn → **Link** → dán URL → kéo vừa khung dọc.

Lỡ để lộ URL overlay? Bấm **Đổi token** ở màn Overlay rồi dán URL mới.

## Xử lý sự cố

| Hiện tượng / thông báo                                        | Cách khắc phục                                                                                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| "Người dùng này hiện không phát LIVE"                         | Bắt đầu live trước rồi bấm Kết nối. Kiểm tra đúng tài khoản.                                                                     |
| "Không tìm thấy phòng LIVE của username này"                  | Kiểm tra chính tả username (không có `@`, không dấu cách). Nếu đúng, có thể TikTok đang chặn tạm thời: đợi vài phút rồi thử lại. |
| "Sign server đang giới hạn tần suất"                          | Đợi vài phút, hoặc thêm `SIGN_API_KEY` vào `.env` rồi chạy lại.                                                                  |
| "Sign server lỗi hoặc từ chối yêu cầu"                        | Kiểm tra `SIGN_API_KEY` / `SIGN_API_BASE_URL` trong `.env`. Để trống cả hai để dùng mặc định.                                    |
| "Lỗi mạng: không kết nối được tới TikTok"                     | Kiểm tra Internet; hệ thống tự thử lại.                                                                                          |
| "TikTok có thể đã đổi giao thức"                              | Cập nhật thư viện: `pnpm --filter @livearena/server up tiktok-live-connector` rồi chạy lại.                                      |
| Overlay trong OBS trống hoặc báo "Token overlay không hợp lệ" | Copy lại URL ở màn Overlay (token có thể đã bị đổi). Kiểm tra cửa sổ `pnpm dev` / `pnpm start` vẫn đang chạy.                    |
| Dashboard báo "Mất kết nối server"                            | Cửa sổ lệnh chạy LiveArena đã bị tắt hoặc lỗi; chạy lại `pnpm dev`.                                                              |
| Nhân vật biến mất khi đổi scene OBS                           | Tắt "Shutdown source when not visible" trong thuộc tính Browser source.                                                          |
| Overlay giật                                                  | Thêm `&debug=1` vào URL để xem FPS. Laptop 2 GPU: cho OBS dùng GPU rời (Windows Settings → Graphics → OBS → High performance).   |
| `pnpm install` báo lỗi build `better-sqlite3`                 | Dùng Node 22 LTS (có bản build sẵn).                                                                                             |
| Cổng 4173 / 5173 đã bị dùng                                   | Đổi `PORT=` trong `.env` (dev: tắt chương trình đang chiếm cổng 5173/5174).                                                      |

## Cấu hình (`.env`)

| Biến                | Mặc định              | Ý nghĩa                                                                                                                         |
| ------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`              | `4173`                | Cổng server.                                                                                                                    |
| `HOST`              | `127.0.0.1`           | Chỉ máy này truy cập được. Đặt `0.0.0.0` để mở cho mạng LAN (có cảnh báo trong log; máy khác dùng link `?token=` in trong log). |
| `SIGN_API_KEY`      | trống                 | API key Euler Stream (tùy chọn). Không bao giờ commit key vào git.                                                              |
| `SIGN_API_BASE_URL` | trống                 | Sign server riêng (tùy chọn).                                                                                                   |
| `LOG_LEVEL`         | `info`                | `debug` để xem chi tiết.                                                                                                        |
| `DB_PATH`           | `./data/livearena.db` | File SQLite (cài đặt, luật, bảng xếp hạng).                                                                                     |

## Chạy bằng Docker (VPS)

```bash
docker compose up -d --build
docker compose logs livearena   # lấy link dashboard có ?token=
```

Compose chỉ mở cổng ra `127.0.0.1:4173` của máy chủ; dùng SSH tunnel hoặc reverse proxy có HTTPS nếu cần truy cập từ xa. Dữ liệu nằm trong volume `livearena-data`.

## Cấu trúc dự án

```
apps/
  server/      Fastify + WebSocket + providers (TikTok, giả lập) + Rules Engine + SQLite
  dashboard/   React + Vite + Tailwind — giao diện điều khiển
  overlay/     Vite + PixiJS v8 — /overlay/<game-id>/
packages/
  shared/      Schema zod dùng chung (sự kiện, action, luật, giao thức WS, danh sách game)
  config/      ESLint / Prettier / tsconfig dùng chung
docs/          ARCHITECTURE, EVENTS, OBS_SETUP, DECISIONS
e2e/           Test Playwright
```

Lệnh cho lập trình viên: `pnpm test` (Vitest), `pnpm test:e2e` (Playwright, cần `pnpm build` và `pnpm exec playwright install chromium` trước), `pnpm lint`, `pnpm typecheck`, `pnpm format`.

## Viết game mới

Một game gồm hai phần: **manifest** (luật mặc định, server dùng) và **phần hiển thị** (PixiJS, overlay dùng).

1. Tạo `apps/overlay/src/games/<ten-game>/index.ts` implement interface `Game` (`apps/overlay/src/types.ts`):

   ```ts
   interface Game {
     id: string;
     init(app: Application, ctx: GameContext): Promise<void>;
     applySnapshot(s: RoomSnapshot): void; // dựng lại trạng thái khi overlay (re)connect
     handle(action: GameAction): void; // mỗi action server gửi tới
     destroy(): void;
   }
   ```

2. Thêm một dòng vào `apps/overlay/src/games/registry.ts`:

   ```ts
   'ten-game': () => import('./ten-game').then((m) => new m.TenGame()),
   ```

3. Khai báo manifest trong `packages/shared/src/games.ts` (id, tên, mô tả, các action game hỗ trợ, luật mặc định).

Dashboard tự hiện game mới trong màn Overlay và Luật chơi. Game mẫu tối giản là [`hello-game`](apps/overlay/src/games/hello-game/index.ts) (~60 dòng): chào người vừa bình luận.

```ts
export class HelloGame implements Game {
  readonly id = 'hello-game';
  private label!: Text;

  async init(app: Application, ctx: GameContext): Promise<void> {
    this.label = new Text({ text: 'Bình luận để được chào!', style: { fontSize: 64, fill: '#ffffff' } });
    this.label.anchor.set(0.5);
    this.label.position.set(ctx.width / 2, ctx.height / 2);
    app.stage.addChild(this.label);
  }

  applySnapshot(s: RoomSnapshot): void {
    if (s.players.length) this.label.text = `${s.players.length} người đang ở đây`;
  }

  handle(action: GameAction): void {
    // Pixi vẽ chữ lên canvas, không phải HTML → nickname chứa <script> chỉ là chữ.
    if (action.type === 'joinFloor') this.label.text = `Xin chào, ${action.user.nickname}!`;
  }

  destroy(): void {
    this.label.destroy();
  }
}
```

Quy tắc: không dùng `innerHTML` với dữ liệu người xem; chỉ dùng đồ họa tự vẽ hoặc tài nguyên CC0 (không logo hay nhân vật có bản quyền).

## Lưu ý pháp lý

- LiveArena dùng thư viện **không chính thức** [`tiktok-live-connector`](https://github.com/zerodytrash/TikTok-Live-Connector) (được dựng bằng cách dịch ngược giao thức), không liên kết hay được TikTok / ByteDance chấp thuận. Nó có thể ngừng hoạt động bất cứ lúc nào khi TikTok thay đổi.
- Bạn tự chịu trách nhiệm tuân thủ Điều khoản dịch vụ và Nguyên tắc cộng đồng của TikTok khi sử dụng.
- LiveArena không thu thập hay gửi dữ liệu đi đâu ngoài máy của bạn: cài đặt, luật và thống kê nằm trong file SQLite cục bộ. Yêu cầu mạng duy nhất ra ngoài là kết nối tới TikTok / sign server (do thư viện thực hiện) và tải ảnh đại diện từ CDN của TikTok qua proxy cục bộ.
- Không dùng logo TikTok hay tài sản có bản quyền trong overlay.

## Tài liệu thêm

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — luồng dữ liệu, giao thức WS, REST API.
- [docs/EVENTS.md](docs/EVENTS.md) — schema và ví dụ JSON mọi sự kiện, action, luật.
- [docs/OBS_SETUP.md](docs/OBS_SETUP.md) — hướng dẫn OBS và TikTok LIVE Studio.
- [docs/DECISIONS.md](docs/DECISIONS.md) — các quyết định kỹ thuật và lý do.
