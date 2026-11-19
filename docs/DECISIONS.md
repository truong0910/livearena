# Nhật ký quyết định kỹ thuật

Mỗi mục: bối cảnh → quyết định → hệ quả. Mục mới thêm vào cuối.

## 1. Thư viện TikTok: `tiktok-live-connector` 2.5.0, theo kiểu dữ liệu thật thay vì README

README của 2.5.0 vẫn mô tả payload kiểu cũ (`comment`, `giftDetails.giftType`, `repeatEnd: boolean`, `viewerCount`, `user.uniqueId`). Bản 2.5.0 thực tế phát message protobuf v3 từ gói `tiktok-live-proto@0.2.4`:

| README nói                    | Thực tế 2.5.0                         |
| ----------------------------- | ------------------------------------- |
| `data.comment`                | `data.content`                        |
| `user.uniqueId`               | `user.displayId` (`user.id` là id số) |
| `giftDetails.giftType === 1`  | `gift.type === 1`                     |
| `repeatEnd: boolean`          | `repeatEnd: number` (0 / khác 0)      |
| `giftDetails.diamondCount`    | `gift.diamondCount`                   |
| `likeCount`, `totalLikeCount` | `count`, `total` (chuỗi)              |
| `viewerCount`                 | `total` (chuỗi) trong `roomUser`      |

Quyết định: chuẩn hóa theo kiểu thật (`apps/server/src/providers/tiktok/raw.ts` khai báo đúng các trường dùng). Khi nâng cấp thư viện, kiểm tra lại bảng này và fixture trong `apps/server/test/fixtures/`.

Fixture được viết tay theo đúng cấu trúc kiểu v3 (không gọi mạng thật để thu thập, theo yêu cầu "không test nào gọi mạng tới TikTok").

## 2. `processInitialData: false`

Gói khởi tạo chứa lịch sử bình luận gần đây; nếu xử lý, khán giả cũ sẽ "lên sàn" hàng loạt ngay khi kết nối. Tắt đi: chỉ sự kiện mới tác động lên game.

## 3. Phiên bản Node, TypeScript, better-sqlite3

- `better-sqlite3@13.x` không có bản build sẵn cho Node 24 trên Windows (phải cài Visual Studio C++). Dùng `~12.11.1`: có bản build sẵn cho Node 20–26, chạy `pnpm install` là xong.
- Yêu cầu Node `>= 20.19` (giới hạn dưới của Vite 8). Khuyến nghị Node 22 LTS.
- TypeScript ghim `~6.0`: TypeScript 7 (bản native) chưa được `typescript-eslint` hỗ trợ.

## 4. Server: build bằng `vite build --ssr`

`@livearena/shared` được dùng trực tiếp từ mã nguồn TypeScript (không có bước build riêng). Bản production của server được Vite bundle: gói workspace được nhúng vào, các phụ thuộc trong `node_modules` (fastify, better-sqlite3, tiktok-live-connector…) giữ nguyên là external. Dev chạy bằng `tsx watch`.

## 5. Một cổng duy nhất khi production; overlay là trang đơn

- Production: dashboard ở `/`, overlay ở `/overlay/<game-id>/`, API ở `/api`, WebSocket ở `/ws`, proxy ảnh ở `/img`.
- Overlay là MỘT trang Vite (`base: /overlay/`), game được chọn theo đoạn đường dẫn; thêm game không cần thêm file HTML.
- Dev: dashboard Vite `:5173` proxy `/api`, `/ws`, `/img` sang server `:4173` và `/overlay` sang Vite overlay `:5174`, nên URL overlay copy từ dashboard dùng được ngay cả khi dev.

## 6. Registry game chia hai nửa

Đặc tả muốn "tạo thư mục game + đăng ký". Server cần biết luật mặc định nhưng không được import mã Pixi, nên:

- `packages/shared/src/games.ts`: manifest (id, tên, action hỗ trợ, luật mặc định) — server và dashboard dùng.
- `apps/overlay/src/games/registry.ts`: phần hiển thị (lazy import) — overlay dùng.

`Game.applySnapshot` nhận `RoomSnapshot` có kiểu thay vì `unknown`.

## 7. Trạng thái game do server giữ (`RoomState`), có kind `snapshot` trong giao thức

Đặc tả liệt kê các kind `action | event | status | config | ping`. Để reload OBS không mất trạng thái, server gửi thêm kind `snapshot` (người trên sàn, huy hiệu, năng lượng, top 3, thời điểm hết BÙNG NỔ) khi overlay kết nối. Server là nguồn sự thật: cho người rời sàn khi quá tải/không tương tác, tính năng lượng và BÙNG NỔ.

Mỗi game có `RoomState` và hàng đợi riêng để action của game này không ảnh hưởng game khác.

## 8. Rules Engine thuần, cooldown và ưu tiên

- `evaluate(rules, event, ctx)` không đọc đồng hồ hay random toàn cục; trả về action + khóa cooldown vừa kích hoạt, bên gọi tự lưu.
- Cooldown theo (luật, người xem).
- Ưu tiên: quà (1000 + kim cương) > follow/share (500) > like (200) > bình luận (100) > khác (50).
- Hàng đợi giới hạn N action trong mọi cửa sổ trượt 1 giây (không phải token bucket, vì token bucket cho phép nổ 2N quanh ranh giới giây). Action chờ quá 15 giây bị bỏ.
- Luật mặc định của "Sàn Nhảy LIVE" theo ví dụ trong đặc tả, trừ luật "Rose → spotlight": thay bằng "quà ≥ 99 kim cương → spotlight 5 giây" vì mục 6 của đặc tả nói spotlight dành cho "quà đạt ngưỡng" (Rose 1 kim cương sẽ spotlight liên tục). Điều kiện `giftName` vẫn được hỗ trợ và có test.

## 9. Gộp combo quà có lưới an toàn

Combo chỉ phát một event khi nhận `repeatEnd ≠ 0`. Nếu tin kết thúc không bao giờ tới (mất gói), sau 10 giây tự phát với count lớn nhất đã biết và bỏ qua tin kết thúc đến muộn. Simulator "Combo Rose ×50" đi qua đúng normalizer + bộ gộp này.

## 10. Bảo mật

- Hai token: `overlayToken` (dán vào OBS, đổi được trên dashboard; đổi xong overlay cũ bị đóng mã 4401) và `adminToken` (điều khiển).
- Dashboard trên chính máy streamer tự lấy admin token qua `/api/bootstrap`, endpoint này chỉ trả lời khi địa chỉ nguồn là loopback **và** Host header là `localhost/127.0.0.1/[::1]` (chặn DNS rebinding). Máy khác trong LAN phải mở link `?token=` in trong log.
- Proxy ảnh chỉ nhận `https` tới các CDN của TikTok (`*.tiktokcdn.com`, `*.tiktokcdn-us.com`, `*.tiktokcdn-eu.com`, `*.ibyteimg.com`, `*.byteimg.com`, `*.muscdn.com`), chỉ nhận ảnh raster (không SVG), tối đa 2 MB, timeout 5 giây, cache 500 ảnh / 1 giờ; ảnh lỗi trả 404 và overlay tự vẽ mặt mặc định.
- Không render HTML từ dữ liệu người xem: dashboard dùng React, overlay vẽ chữ bằng Pixi lên canvas. ESLint cấm `innerHTML`, `outerHTML`, `dangerouslySetInnerHTML`.

## 11. Thống kê

Một phiên mới bắt đầu mỗi lần bấm Kết nối hoặc "Bắt đầu phiên mới". Sự kiện giả lập cũng được tính vào thống kê (id người xem giả có tiền tố `sim_`) để thử bảng xếp hạng và top 3 khi chưa live.

## 12. Hiệu năng overlay "Sàn Nhảy LIVE"

Đo bằng Playwright, đếm khung hình thật (rAF) trong lúc 150 nhân vật + 20 pháo hoa:

| GPU                    | Trước  | Sau                                                        |
| ---------------------- | ------ | ---------------------------------------------------------- |
| Intel UHD (iGPU)       | 26 fps | ~58–60 fps (trung bình, tự hạ độ phân giải render còn 70%) |
| NVIDIA RTX 3050 Laptop | —      | 144 fps (khóa theo tần số màn hình)                        |

CPU mỗi khung chỉ ~2–3 ms; nút thắt là fill-rate GPU trên canvas 1080×1920. Các thay đổi: tắt MSAA (đồ họa đã nướng có khử răng cưa); nướng nền tĩnh thành một sprite; tắt hẳn lớp phủ toàn màn hình khi không dùng; mọi đồ họa nhân vật trong một texture atlas; tên dùng `BitmapText`; luồng đèn là hình thang thật thay vì sprite chữ nhật; hạt pháo hoa rảnh có kích thước 0; gom việc vẽ lại chữ top 3.

**Độ phân giải render thích ứng**: canvas logic luôn 1080×1920; nếu có ≥ 2 giây dưới 57 fps trong 6 giây gần nhất thì hạ backbuffer 1 → 0.85 → 0.7 (chỉ hạ, không tăng lại, để không dao động). Tắt bằng `?quality=full`.

Test hiệu năng (`e2e/perf.spec.ts`) chỉ in số đo; đặt `LA_PERF_STRICT=1` để bắt buộc trung bình ≥ 55 fps (chỉ nên bật trên máy có GPU thật, vì CI dùng WebGL phần mềm).

Trên laptop hai GPU, Chrome/OBS mặc định có thể chạy trên iGPU: chọn "High performance" cho OBS trong Windows Settings → Graphics.

## 13. Dashboard: thiết kế "phòng máy phát sóng"

Xem `DESIGN.md` và `PRODUCT.md`. Đỏ chỉ dành cho trạng thái ĐANG LIVE; lỗi dùng cam đất.

## 14. Docker

Image chạy `HOST=0.0.0.0` bên trong container (bắt buộc để port-forward hoạt động), nhưng `docker-compose.yml` chỉ publish ra `127.0.0.1:4173`. Vì request đi qua mạng Docker, `/api/bootstrap` không coi là local: mở dashboard bằng link `?token=` in trong `docker compose logs`.

Chưa build thử image trên máy phát triển (Docker Desktop không chạy); job `docker` trong CI build image ở mỗi lần push.

## 16. Game có điểm / đội / vòng chơi (Kéo Co, Đua Tim, Vòng Quay)

- Thêm action luật `joinTeam`, `addScore` (`per`: mỗi sự kiện / × số like-quà / × kim cương), `spin`; manifest game có `round: { mode: 'team' | 'solo', target }`.
- `RoomState` là nguồn sự thật của điểm: phát `score` (kèm tổng của người và điểm hai đội) và `roundWin`, rồi đặt điểm về 0 (giữ người chơi và đội). Snapshot có `score`, `team`, `teamScores` nên reload OBS không mất vòng đang chơi.
- Game đội: người cộng điểm mà chưa chọn đội được xếp vào đội ít người hơn, để ai chỉ thả tim cũng góp sức.
- Vòng quay: server chọn ô trúng (Rules Engine nhận `random` được inject) để mọi overlay đang mở hiện cùng kết quả; overlay chỉ diễn hoạt cho dừng đúng ô đó (E2E kiểm tra ô dưới kim = ô server chọn).
- Regex luật mặc định dùng `(?=\s|$)` thay `\b`: `\b` của JavaScript chỉ hiểu chữ ASCII nên "đỏ" sẽ không bao giờ khớp.

## 15. `pnpm dev` trên Windows

- `tsx watch` bị treo khi chạy dưới `concurrently` (stdin không phải TTY): server không bao giờ mở cổng. Dùng watch có sẵn của Node: `node --watch --watch-preserve-output --import tsx src/index.ts --dev` (vẫn theo dõi cả file của `@livearena/shared`).
- Vite của dashboard và overlay bind tường minh `127.0.0.1`: trên Windows, `localhost` có thể chỉ bind IPv6 `::1`, làm proxy `/overlay` từ dashboard (đi tới `127.0.0.1:5174`) bị từ chối. Đồng thời chỉ máy này truy cập được dev server.
- `.gitattributes` ép LF để `prettier --check` không fail trên máy Windows có `core.autocrlf`.
