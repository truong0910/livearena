# Design — LiveArena dashboard

Phạm vi: `apps/dashboard` (công cụ điều khiển, chế độ Operate). Overlay game (`apps/overlay`) là sản phẩm hiển thị cho khán giả, có thế giới hình ảnh riêng và không theo file này.

## Ý tưởng

Phòng máy phát sóng: giao diện gần như đơn sắc trên nền graphite trung tính, để streamer liếc một cái là đọc được trạng thái khi đang live trong phòng tối cạnh OBS. Màu chỉ được dùng khi mang nghĩa.

## Màu (token trong `apps/dashboard/src/index.css`, `@theme`)

| Token                     | Giá trị                           | Vai trò                                                 |
| ------------------------- | --------------------------------- | ------------------------------------------------------- |
| `bg`                      | `#111213`                         | Nền trang, nền ô nhập                                   |
| `panel`                   | `#18191b`                         | Khối nội dung, sidebar                                  |
| `raised`                  | `#202124`                         | Nút phụ, mục đang chọn, hover                           |
| `line` / `line-strong`    | `#2a2c30` / `#3b3e43`             | Viền 1px, đường kẻ                                      |
| `ink` / `ink-2` / `ink-3` | `#ebe9e6` / `#aeaca8` / `#8a8884` | Chữ chính / phụ / chú thích (≥4.5:1 trên `bg`)          |
| `action`                  | `#3f6db5`                         | Nút chính, công tắc bật, focus (`action-ink` `#9dbbea`) |
| `tally`                   | `#e5484d`                         | **Chỉ** dùng cho trạng thái ĐANG LIVE (đèn on-air)      |
| `warn`                    | `#d98a3a`                         | Lỗi, cảnh báo, hành động phá hủy                        |
| `ok`                      | `#5fae84`                         | Chấm "Server OK"                                        |

Quy tắc: đỏ tally không được dùng cho lỗi hay nút. Không gradient, không glow, không bóng đổ trang trí.

## Chữ

System UI stack, cỡ cơ sở 14px; tiêu đề khối 15px/600, tiêu đề trang 17px/600, nhãn 12–13px. Số liệu dùng `tabular-nums` (`.tnum`). Monospace chỉ cho giờ, URL, chi tiết lỗi kỹ thuật.

## Thành phần

- **Card**: viền 1px `line`, bo 8px, header tách bằng đường kẻ, không lồng card.
- **Button**: cao 32px, bo 5px; `primary` (action), `secondary` (raised + viền), `danger` (viền cam), `ghost`.
- **StatusBadge**: đèn tally — chữ in hoa nhỏ + chấm; sáng đỏ đặc khi live, viền xám khi chưa live, cam khi lỗi, nhịp thở khi đang kết nối (tắt khi `prefers-reduced-motion`).
- **Wordmark**: chấm trước chữ "LiveArena" là đèn tally, đỏ khi đang live.
- **Icon**: bộ SVG tự vẽ nét 1.6px (`components/icons.tsx`); không dùng emoji làm icon.
- **Chip lọc / segmented**: viền `line`, chọn = `raised` + `line-strong` + chữ `ink`.

## Bố cục

Sidebar 208px (desktop), thanh tab cuộn ngang (mobile). Header mỗi màn: tiêu đề trái, dải trạng thái phát sóng phải. Nội dung căn trái, rộng tối đa 72rem.
