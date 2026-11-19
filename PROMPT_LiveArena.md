# PROMPT CHO CODING AGENT — Dự án "LiveArena"

> Bản đặc tả để giao cho coding agent. Đọc hết trước khi viết code. Phần nào chưa rõ thì chọn phương án hợp lý nhất, ghi lại trong `docs/DECISIONS.md` rồi làm tiếp, không dừng lại hỏi.

---

## 0. Vai trò & mục tiêu

Bạn là senior full-stack engineer. Hãy xây **LiveArena**: một nền tảng game tương tác cho TikTok LIVE, chạy trên máy của streamer. Luồng hoạt động:

1. Streamer nhập **username TikTok** đang live trong trang Dashboard.
2. Server kết nối tới phòng LIVE, nhận sự kiện real-time: bình luận, quà, like, follow, share, người vào phòng.
3. Sự kiện được chuẩn hóa, đi qua **Rules Engine**, rồi đẩy tới **Overlay/Game** (trang web 9:16) qua WebSocket.
4. Streamer dán URL overlay vào **OBS** hoặc **TikTok LIVE Studio** dưới dạng Browser Source để khán giả thấy trên live.

Yêu cầu chất lượng như một dự án thật sắp phát hành: code sạch, có kiểu dữ liệu chặt, có test, có tài liệu, xử lý lỗi đầy đủ, chạy được ngay sau `pnpm install && pnpm dev`.

---

## 1. Phạm vi phiên bản đầu (v1)

### Có trong v1
- **Server** kết nối TikTok LIVE theo kiến trúc provider (đổi được nguồn sự kiện).
- **Simulator provider**: tạo sự kiện giả để test khi không live. Đây là tính năng bắt buộc, không phải phụ.
- **Dashboard** (web, tiếng Việt): kết nối/ngắt, trạng thái, log sự kiện, bảng giả lập, cấu hình luật, copy URL overlay.
- **2 overlay**:
  1. `alerts`: thông báo quà, follow, share và bình luận bay. Overlay đơn giản để kiểm tra kết nối.
  2. `dance-floor`: game chính **"Sàn Nhảy LIVE"** (mô tả ở mục 6).
- Lưu cấu hình và bảng xếp hạng cục bộ (SQLite).
- README tiếng Việt, hướng dẫn OBS và LIVE Studio.

### Không có trong v1 (không làm, nhưng thiết kế phải chừa chỗ)
- Tài khoản người dùng, thanh toán, multi-tenant trên cloud.
- Gửi bình luận hoặc thao tác ngược lại lên TikTok (chỉ **đọc** sự kiện).
- Đăng nhập TikTok bằng cookie/session của người dùng.

---

## 2. Tech stack (bắt buộc)

- **Node.js ≥ 20**, **TypeScript** (`strict: true`), **pnpm workspaces** monorepo.
- Server: **Fastify** + **ws** (hoặc `@fastify/websocket`), **zod** để validate, **pino** để log, **better-sqlite3** để lưu trữ.
- Kết nối TikTok: **`tiktok-live-connector`** (bản 2.x mới nhất). **Trước khi code, đọc README của đúng phiên bản đã cài** để lấy tên event, cấu trúc payload và cách cấu hình sign server (`signApiKey` / `SignConfig`). Không đoán API từ trí nhớ, vì thư viện thay đổi thường xuyên.
- Dashboard: **React + Vite + TypeScript**, Tailwind CSS.
- Overlay/game: **Vite + TypeScript + PixiJS v8** (dùng WebGL, cần đạt 60fps).
- Test: **Vitest** (unit), **Playwright** (smoke test overlay và dashboard).
- Chất lượng: ESLint + Prettier, `tsc --noEmit` trong CI, GitHub Actions workflow chạy lint, typecheck và test.

---

## 3. Cấu trúc repo

```
livearena/
├─ apps/
│  ├─ server/            # Fastify + WS + providers + rules engine + DB
│  ├─ dashboard/         # React UI điều khiển
│  └─ overlay/           # Vite multi-page: /alerts, /dance-floor
├─ packages/
│  ├─ shared/            # Kiểu dữ liệu, zod schema, protocol WS (dùng chung)
│  └─ config/            # eslint/tsconfig/prettier dùng chung
├─ docs/
│  ├─ ARCHITECTURE.md
│  ├─ EVENTS.md          # Schema sự kiện chuẩn hóa + ví dụ JSON
│  ├─ OBS_SETUP.md       # Hướng dẫn có ảnh minh họa dạng mô tả
│  └─ DECISIONS.md       # Nhật ký quyết định kỹ thuật
├─ .env.example
├─ .github/workflows/ci.yml
└─ README.md             # Tiếng Việt
```

---

## 4. Kiến trúc server

### 4.1 Event Provider (interface)
```ts
interface EventProvider {
  readonly name: 'tiktok' | 'simulator';
  connect(opts: { username: string }): Promise<void>;
  disconnect(): Promise<void>;
  on(handler: (e: LiveEvent) => void): () => void;      // trả về hàm hủy đăng ký
  status(): ProviderStatus;                              // idle | connecting | live | offline | error
}
```
- `TikTokProvider`: bọc `tiktok-live-connector` và **chuẩn hóa** payload gốc thành `LiveEvent`. Không để payload gốc của TikTok lọt ra ngoài provider.
- `SimulatorProvider`: phát sự kiện theo lệnh từ dashboard, và có chế độ "auto" (sinh ngẫu nhiên N sự kiện/giây với tên và avatar giả).
- Hai provider chạy song song được: khi đang live thật vẫn bắn sự kiện giả để test.

### 4.2 Sự kiện chuẩn hóa (`packages/shared`)
Định nghĩa bằng zod, discriminated union theo `type`:
```ts
type LiveUser = { id: string; uniqueId: string; nickname: string; avatarUrl?: string;
                  isFollower?: boolean; isModerator?: boolean; isSubscriber?: boolean };

type LiveEvent =
  | { type: 'chat';   id: string; ts: number; user: LiveUser; text: string }
  | { type: 'gift';   id: string; ts: number; user: LiveUser; giftId: number; giftName: string;
      diamonds: number; count: number; imageUrl?: string }
  | { type: 'like';   id: string; ts: number; user: LiveUser; count: number; totalLikes?: number }
  | { type: 'follow'; id: string; ts: number; user: LiveUser }
  | { type: 'share';  id: string; ts: number; user: LiveUser }
  | { type: 'member'; id: string; ts: number; user: LiveUser }          // vào phòng
  | { type: 'roomStats'; id: string; ts: number; viewerCount: number }
  | { type: 'streamEnd'; id: string; ts: number };
```
Mỗi event có `source: 'tiktok' | 'simulator'`.

**Quy tắc chuẩn hóa quan trọng:**
- **Gift streak (combo):** với quà có thể combo, TikTok gửi nhiều cập nhật trong lúc người dùng bấm liên tục. Chỉ phát **một** event `gift` khi combo **kết thúc**, với `count` là tổng. Quà không combo thì phát ngay. Kiểm tra lại field đánh dấu combo và kết thúc combo (ví dụ `giftType`, `repeatEnd`, `repeatCount`) trong README của phiên bản thư viện đang dùng, rồi ghi kết luận vào `docs/EVENTS.md`.
- **Like:** gộp (debounce) theo user trong 1 giây để overlay không bị ngập sự kiện.
- **Dedupe:** loại sự kiện trùng theo `msgId` (hoặc hash) trong cửa sổ 30 giây.
- `diamonds` = giá trị kim cương của 1 quà × `count`.

### 4.3 Độ tin cậy kết nối
- Tự kết nối lại với **exponential backoff + jitter** (1s → tối đa 60s), tối đa X lần (cấu hình được).
- Phân loại lỗi và hiển thị thông điệp tiếng Việt dễ hiểu trên dashboard:
  - người dùng không đang live,
  - username không tồn tại,
  - sign server lỗi hoặc bị giới hạn tần suất (rate limit),
  - mạng lỗi,
  - TikTok đổi giao thức (lỗi handshake bất thường) → gợi ý cập nhật thư viện.
- Khi nhận `streamEnd` thì chuyển trạng thái về `offline` và không retry vô hạn.
- Sign server cấu hình qua `.env`: `SIGN_API_KEY`, `SIGN_API_BASE_URL` (để trống thì dùng mặc định của thư viện). **Không hardcode key.**

### 4.4 Rules Engine
- Input: `LiveEvent`. Output: danh sách `GameAction` gửi tới overlay.
- Luật lưu dạng **JSON có schema** (zod), sửa được trên dashboard và lưu vào SQLite. Ví dụ:
```json
[
  { "when": { "type": "chat" },                          "do": { "action": "joinFloor" } },
  { "when": { "type": "chat", "textMatches": "^!nhay" }, "do": { "action": "dance", "style": "random" } },
  { "when": { "type": "like" },                          "do": { "action": "addEnergy", "amountPerLike": 1 } },
  { "when": { "type": "gift", "minDiamonds": 1 },        "do": { "action": "firework", "scaleByDiamonds": true } },
  { "when": { "type": "gift", "giftName": "Rose" },      "do": { "action": "spotlight", "seconds": 5 } },
  { "when": { "type": "follow" },                        "do": { "action": "badge", "badge": "fan" } }
]
```
- Có **cooldown** theo user/action và **hàng đợi ưu tiên**: quà lớn ưu tiên hơn comment. Overlay không bao giờ phải nhận quá N action/giây (cấu hình được).
- Rules Engine là hàm thuần (pure), dễ test. Bắt buộc có unit test bao phủ cho phần này.

### 4.5 Giao thức WebSocket
- Endpoint `/ws?role=overlay&game=dance-floor&token=...` và `/ws?role=dashboard&token=...`.
- Message có version: `{ v: 1, kind: 'action' | 'event' | 'status' | 'config' | 'ping', payload }`. Validate cả hai chiều bằng zod.
- Overlay tự kết nối lại khi rớt mạng. Server gửi **snapshot state** (người trên sàn, năng lượng, top) khi overlay kết nối lại, để reload OBS không làm mất trạng thái game.

### 4.6 Lưu trữ (SQLite)
- Bảng: `settings`, `rules`, `sessions` (mỗi phiên live), `user_stats` (comment, like, diamonds theo phiên và tổng), `event_log` (tùy chọn, có giới hạn dung lượng hoặc tự xóa sau 7 ngày).
- Migration có version.

### 4.7 Bảo mật
- Mặc định bind `127.0.0.1`. Muốn mở LAN phải bật cờ `HOST=0.0.0.0` và có cảnh báo trong log.
- URL overlay chứa **token ngẫu nhiên** sinh lần đầu chạy, lưu trong DB, có nút "đổi token" trên dashboard.
- Escape toàn bộ text từ người xem (nickname, comment) trước khi render. Không dùng `innerHTML` với dữ liệu người dùng.
- Avatar: proxy qua server (`/img?url=`), chỉ cho phép domain CDN của TikTok, có cache và timeout, ảnh lỗi thì dùng avatar mặc định. Mục đích là tránh lỗi CORS khi đưa ảnh vào texture WebGL.
- Bộ lọc từ ngữ (blacklist) cấu hình được: comment chứa từ cấm không hiện lên overlay.

---

## 5. Dashboard (tiếng Việt)

Các màn hình:
1. **Kết nối**: ô username, nút Kết nối/Ngắt, badge trạng thái (màu), số người xem, thời lượng phiên, thông báo lỗi dễ hiểu.
2. **Sự kiện**: feed real-time (lọc theo loại), tạm dừng cuộn, phân biệt nguồn `tiktok` và `simulator`.
3. **Giả lập**: các nút "Bình luận", "Like ×10", "Tặng Rose", "Tặng quà lớn", "Follow", "Share"; ô nhập nội dung comment; công tắc "Auto" kèm thanh trượt tần suất.
4. **Luật chơi**: chỉnh luật bằng form (không bắt người dùng sửa JSON thô), có chế độ xem JSON cho người nâng cao, có nút khôi phục mặc định.
5. **Overlay**: danh sách overlay, nút copy URL, xem trước (iframe 9:16), hướng dẫn ngắn cách dán vào OBS và LIVE Studio.
6. **Bảng xếp hạng**: top theo phiên và theo tổng, nút reset phiên.

UI gọn, dark mode, responsive. Mọi nút có trạng thái loading/disabled. Có empty state và error state.

---

## 6. Game chính: "Sàn Nhảy LIVE" (`/dance-floor`)

Canvas **1080×1920**, nền có thể bật **trong suốt** (`?transparent=1`) để chồng lên camera.

**Cơ chế:**
- **Bình luận** → người xem "lên sàn": một nhân vật (sprite đơn giản tự vẽ bằng Pixi Graphics, đầu là avatar tròn), tên hiển thị bên dưới. Tối đa **150 nhân vật** (cấu hình được). Khi đầy, người không tương tác lâu nhất rời sàn.
- Nhân vật **idle-dance** liên tục. Người không tương tác sau 5 phút (cấu hình được) thì mờ dần rồi rời sàn.
- `!nhay` → nhân vật đó nhảy một điệu đặc biệt trong 3 giây.
- **Like** → tăng thanh **Năng lượng sàn** (góc trên). Đầy thanh → "BÙNG NỔ": đèn đổi màu, mọi người nhảy nhanh hơn trong 10 giây, rồi thanh reset.
- **Quà** → pháo hoa bắn từ vị trí nhân vật người tặng, quy mô theo số kim cương. Quà đạt ngưỡng → **Spotlight**: camera zoom vào nhân vật đó trong N giây, hiện banner tên + tên quà.
- **Follow** → nhân vật nhận huy hiệu "Fan" (ngôi sao trên đầu).
- **Top 3** người tặng nhiều kim cương nhất phiên hiển thị cố định ở góc, kèm vương miện vàng/bạc/đồng trên nhân vật.
- Banner trên cùng xoay vòng: "Bình luận để lên sàn • Gõ !nhay • Thả tim để bùng nổ".

**Hiệu năng:** giữ 60fps với 150 nhân vật và 20 hiệu ứng pháo hoa đồng thời trên máy tầm trung. Dùng object pooling cho particle, cache texture avatar, giới hạn particle tối đa. Hiện FPS khi có `?debug=1`.

**Âm thanh (tùy chọn, mặc định tắt):** hiệu ứng ngắn khi có quà, bật bằng `?sound=1`. Chỉ dùng âm thanh tự tạo bằng Web Audio API hoặc file có giấy phép CC0 (ghi nguồn trong `docs/`).

**Tài nguyên đồ họa:** chỉ dùng hình tự vẽ bằng code hoặc tài nguyên CC0. **Không** dùng logo hay nhân vật có bản quyền, kể cả logo TikTok.

---

## 7. Overlay `alerts` (`/alerts`)
- Thông báo trượt vào/ra cho quà (ảnh quà, tên người tặng, ×count), follow, share. Có hàng đợi, mỗi thông báo hiện 4 giây.
- Bình luận bay ngang màn hình (dạng danmaku), tối đa 8 dòng cùng lúc, có thể tắt bằng `?chat=0`.
- Nền trong suốt mặc định.

---

## 8. Cấu hình & chạy

`.env.example`:
```
PORT=4173
HOST=127.0.0.1
SIGN_API_KEY=
SIGN_API_BASE_URL=
LOG_LEVEL=info
DB_PATH=./data/livearena.db
```

Scripts gốc:
- `pnpm dev`: chạy server, dashboard và overlay cùng lúc (concurrently), in ra URL dashboard.
- `pnpm build` và `pnpm start`: bản production. Server phục vụ luôn file tĩnh của dashboard và overlay trên **một cổng duy nhất**.
- `pnpm test`, `pnpm lint`, `pnpm typecheck`.

Thêm `Dockerfile` (multi-stage, user non-root) và `docker-compose.yml` cho ai muốn chạy trên VPS.

---

## 9. Kiểm thử (bắt buộc)

- **Unit (Vitest):**
  - Chuẩn hóa sự kiện từ payload mẫu của thư viện (lưu fixture JSON trong `apps/server/test/fixtures/`).
  - Gộp gift streak: nhiều cập nhật combo → đúng 1 event với `count` đúng.
  - Debounce like, dedupe.
  - Rules Engine: mỗi loại luật, cooldown, thứ tự ưu tiên, giới hạn tần suất.
  - Backoff tính đúng thời gian chờ.
- **Integration:** khởi động server với SimulatorProvider, kết nối WS client giả làm overlay, bắn sự kiện, kiểm tra nhận đúng `GameAction`.
- **E2E (Playwright):** mở dashboard → bật simulator → mở `/dance-floor` → bắn comment và quà → kiểm tra nhân vật xuất hiện (qua state debug expose trên `window.__LA_DEBUG__` khi `?debug=1`).
- CI chạy hết các test trên. Không test nào được gọi mạng thật tới TikTok.

---

## 10. Tài liệu

- **README.md (tiếng Việt):** giới thiệu, yêu cầu hệ thống, cài đặt 5 bước, chạy thử bằng simulator, kết nối live thật, thêm vào OBS/LIVE Studio, xử lý sự cố thường gặp (bảng lỗi → cách khắc phục), cấu trúc dự án, cách viết game mới.
- **docs/ARCHITECTURE.md:** sơ đồ (Mermaid) luồng TikTok → Provider → Normalizer → Rules → WS → Overlay.
- **docs/EVENTS.md:** schema và ví dụ JSON của mọi loại sự kiện và action.
- **docs/OBS_SETUP.md:** OBS (Browser Source 1080×1920, bật "Shutdown source when not visible" = off, FPS 60) và TikTok LIVE Studio (thêm nguồn Link/Web).
- **Mục Lưu ý pháp lý** trong README: dự án dùng thư viện không chính thức (reverse-engineered), có thể ngừng hoạt động khi TikTok thay đổi; người dùng tự chịu trách nhiệm tuân thủ điều khoản TikTok; dự án không thu thập hay lưu dữ liệu ngoài máy người dùng.

---

## 11. Hướng dẫn mở rộng: viết game mới

Thiết kế để thêm game chỉ cần:
1. Tạo thư mục `apps/overlay/src/games/<ten-game>/` implement interface:
```ts
interface Game {
  id: string;
  init(app: PIXI.Application, ctx: GameContext): Promise<void>;
  applySnapshot(s: unknown): void;
  handle(action: GameAction): void;
  destroy(): void;
}
```
2. Đăng ký game trong registry, khai báo các action mà game hỗ trợ và luật mặc định.
3. Dashboard tự hiện game mới trong danh sách overlay.

Viết hướng dẫn này trong README kèm game mẫu tối giản `hello-game` (khoảng 50 dòng).

---

## 12. Kế hoạch thực hiện (làm theo thứ tự, commit sau mỗi bước)

1. Khởi tạo monorepo, cấu hình TS/ESLint/Prettier/Vitest/CI. `pnpm dev` chạy được 3 app rỗng.
2. `packages/shared`: schema sự kiện, action, protocol WS và test.
3. Server: Fastify, WS, SimulatorProvider, Rules Engine và test.
4. Overlay `alerts` chạy với simulator.
5. Dashboard: Kết nối, Sự kiện, Giả lập, Overlay.
6. TikTokProvider: chuẩn hóa, streak, dedupe, reconnect, phân loại lỗi, fixture test.
7. Game `dance-floor` đầy đủ cơ chế và đạt yêu cầu hiệu năng.
8. SQLite: luật, bảng xếp hạng, phiên. Hoàn thiện màn Luật chơi và Bảng xếp hạng.
9. Bảo mật: token, proxy ảnh, bộ lọc từ, bind localhost.
10. Docker, tài liệu, E2E, dọn dẹp.

---

## 13. Tiêu chí nghiệm thu (Definition of Done)

- [ ] Clone mới → `pnpm install && pnpm dev` chạy không lỗi trên Windows và macOS.
- [ ] Không cần TikTok: bật simulator trên dashboard → `/dance-floor` có nhân vật lên sàn, pháo hoa khi tặng quà, bùng nổ khi đủ like.
- [ ] Nhập username **đang live thật** → sự kiện thật hiện trên dashboard trong vòng 10 giây và tác động lên game.
- [ ] Ngắt mạng 30 giây rồi bật lại → tự kết nối lại; overlay reload vẫn giữ trạng thái.
- [ ] Combo 50 Rose → đúng **1** thông báo "×50", không spam.
- [ ] 150 nhân vật + pháo hoa liên tục vẫn ≥ 55fps (đo bằng `?debug=1`).
- [ ] `pnpm lint && pnpm typecheck && pnpm test` xanh; CI xanh.
- [ ] Không có secret trong repo. Comment hoặc nickname chứa `<script>` không thực thi.
- [ ] README đủ để một streamer không biết code làm theo được.

---

## 14. Quy tắc làm việc cho agent

- Kiểm tra phiên bản và tài liệu thực tế của thư viện trước khi dùng. Nếu khác với đặc tả này thì **theo tài liệu thực tế** và ghi lại vào `DECISIONS.md`.
- Không bỏ qua test để "cho nhanh". Không để `any` trừ khi có comment giải thích.
- Giữ các file ở kích thước hợp lý (< ~300 dòng). Tách module rõ ràng.
- Khi xong mỗi bước trong mục 12: chạy lint, typecheck và test, rồi tóm tắt ngắn đã làm gì và còn gì.
- Kết thúc: báo cáo checklist mục 13, đánh dấu mục nào đã kiểm chứng và mục nào cần người dùng kiểm tra với live thật.
