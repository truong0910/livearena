# Kiến trúc

## Luồng sự kiện

```mermaid
flowchart LR
  TT[TikTok LIVE<br/>Webcast] -->|tiktok-live-connector 2.5| TP[TikTokProvider]
  SIM[Dashboard<br/>màn Giả lập] -->|POST /api/simulate| SP[SimulatorProvider]
  TP --> N[normalize + gộp combo quà]
  SP --> N2[sự kiện chuẩn hóa]
  N --> HUB
  N2 --> HUB
  subgraph HUB[Hub]
    D[Dedupe 30s] --> L[Gộp like 1s]
    L --> F[Lọc từ cấm]
    F --> ST[(SQLite<br/>thống kê, nhật ký)]
    F --> R[Rules Engine<br/>hàm thuần]
    R --> Q[Hàng đợi ưu tiên<br/>≤ N action/giây]
    Q --> RS[RoomState<br/>mỗi game]
  end
  RS -->|WS kind=action / snapshot| OV[Overlay<br/>PixiJS 1080×1920]
  HUB -->|WS kind=event / status| DB[Dashboard React]
  OV --> OBS[OBS / TikTok LIVE Studio]
```

## Thành phần

| Thư mục                     | Vai trò                                                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared`           | Schema zod dùng chung: `LiveEvent`, `GameAction`, luật, giao thức WS, manifest game, cài đặt.                                            |
| `packages/config`           | ESLint, Prettier, tsconfig dùng chung.                                                                                                   |
| `apps/server/src/providers` | `EventProvider` (TikTok, simulator), backoff, phân loại lỗi, chuẩn hóa payload. Payload gốc của TikTok không ra khỏi `providers/tiktok`. |
| `apps/server/src/pipeline`  | Dedupe, gộp like.                                                                                                                        |
| `apps/server/src/rules`     | Rules Engine (thuần), hàng đợi giới hạn tần suất, `RoomState` (nguồn sự thật của snapshot).                                              |
| `apps/server/src/hub.ts`    | Điều phối providers → pipeline → luật → overlay; trạng thái cho dashboard.                                                               |
| `apps/server/src/http`      | REST API, WebSocket, proxy ảnh, phục vụ file tĩnh, xác thực.                                                                             |
| `apps/server/src/db`        | SQLite: migration có version (`PRAGMA user_version`), repository.                                                                        |
| `apps/overlay`              | Trang overlay duy nhất; `src/games/<id>/` là từng game.                                                                                  |
| `apps/dashboard`            | Giao diện điều khiển tiếng Việt.                                                                                                         |

## Giao thức WebSocket (`/ws`)

- Overlay: `/ws?role=overlay&game=<id>&token=<overlayToken>`
- Dashboard: `/ws?role=dashboard&token=<adminToken>`

Mọi message có dạng `{ "v": 1, "kind": ..., "payload": ... }` và được validate bằng zod ở cả hai đầu.

| kind       | Chiều           | Ai nhận   | payload                                                              |
| ---------- | --------------- | --------- | -------------------------------------------------------------------- |
| `config`   | server → client | overlay   | `OverlayConfig` (maxPlayers, idleTimeoutSec, energyMax, boomSeconds) |
| `snapshot` | server → client | overlay   | `RoomSnapshot`, gửi ngay khi kết nối                                 |
| `action`   | server → client | overlay   | `GameAction`                                                         |
| `event`    | server → client | dashboard | `{ event: LiveEvent, filtered: boolean }`                            |
| `status`   | server → client | dashboard | `HubStatus`                                                          |
| `ping`     | hai chiều       | cả hai    | `{ t: number }`                                                      |

Mã đóng kết nối: `4400` sai tham số, `4401` sai token (hoặc token vừa bị đổi), `4404` game không tồn tại. Overlay tự kết nối lại (0.5s → 10s) trừ khi bị đóng bằng 4401/4404. Server ping mỗi 20 giây và ngắt kết nối không trả lời.

## REST API

Mọi route `/api/*` (trừ `/api/bootstrap`) cần header `x-admin-token`.

| Route                                                                   | Mục đích                                                                   |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `GET /api/bootstrap`                                                    | Trả admin token, chỉ cho request từ chính máy (loopback + Host localhost). |
| `GET /api/state`                                                        | Trạng thái, overlay token, cài đặt, danh sách game.                        |
| `POST /api/connect` `{username}` / `POST /api/disconnect`               | Kết nối / ngắt TikTok.                                                     |
| `POST /api/simulate` `{kind, text?, count?}`                            | Bắn sự kiện giả.                                                           |
| `POST /api/simulate/auto` `{enabled, ratePerSec}`                       | Chế độ giả lập tự động.                                                    |
| `GET /api/rules`, `PUT /api/rules/:game`, `POST /api/rules/:game/reset` | Luật chơi.                                                                 |
| `GET/PUT /api/settings`                                                 | Cài đặt chung, từ cấm.                                                     |
| `POST /api/token/rotate`                                                | Đổi overlay token.                                                         |
| `GET /api/leaderboard?scope=session\|total`, `POST /api/session/reset`  | Bảng xếp hạng, phiên mới.                                                  |
| `GET /img?url=`                                                         | Proxy ảnh CDN TikTok (không cần token).                                    |
| `GET /healthz`                                                          | Kiểm tra sống.                                                             |

## Độ tin cậy kết nối TikTok

Lỗi được phân loại (`invalid_username`, `not_live`, `user_not_found`, `sign_error`, `rate_limited`, `network`, `protocol`, `unknown`) kèm thông điệp tiếng Việt. Lỗi có thể thử lại sẽ được thử lại với exponential backoff + jitter ±20% (1s → 60s), tối đa `maxRetries` lần (cài đặt). Mất kết nối giữa chừng → tự kết nối lại. `streamEnd` → trạng thái `offline`, không thử lại.

## Lưu trữ (SQLite)

`settings` (key/value JSON, gồm cả token), `rules` (JSON theo game), `sessions`, `user_stats` (bình luận/like/kim cương theo phiên; "tổng" là SUM qua các phiên), `event_log` (tự xóa sau 7 ngày, tối đa 50.000 dòng).
