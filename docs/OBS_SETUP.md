# Đưa overlay lên live

Lấy URL ở màn **Overlay** của dashboard (nút **Copy URL**). URL có dạng:

```
http://localhost:4173/overlay/dance-floor/?token=XXXXXXXX
```

Khi chạy `pnpm dev`, URL bắt đầu bằng `http://localhost:5173`; cách dùng giống hệt.

## OBS Studio

1. Trong khung **Sources**, bấm **+** → **Browser**, đặt tên (ví dụ "Sàn Nhảy LIVE") → **OK**.
2. Trong cửa sổ thuộc tính:
   - **URL**: dán URL overlay.
   - **Width**: `1080`, **Height**: `1920`.
   - Bật **Use custom frame rate**, chọn **60**.
   - **Tắt** "Shutdown source when not visible" (nếu bật, game bị dừng mỗi khi bạn đổi scene).
   - Có thể bật "Refresh browser when scene becomes active"; trạng thái game được server giữ nên reload không mất người trên sàn.
3. Bấm **OK**. Kéo nguồn cho vừa khung dọc. Canvas OBS nên là 1080×1920 (Settings → Video → Base/Output Resolution) khi live dọc.
4. Overlay "Thông báo" mặc định nền trong suốt: đặt nó **trên** nguồn camera. "Sàn Nhảy LIVE" mặc định có nền; bật "Nền trong suốt" ở dashboard (hoặc thêm `&transparent=1`) nếu muốn chồng lên camera.

Ảnh minh họa (mô tả): cửa sổ "Properties for 'Sàn Nhảy LIVE'" có ô URL ở trên cùng, hai ô Width/Height ngay bên dưới, các ô tích "Use custom frame rate" và "Shutdown source when not visible" ở giữa, nút OK ở góc phải dưới.

**Laptop có 2 GPU**: Windows Settings → System → Display → Graphics → thêm `obs64.exe` → chọn **High performance**. Overlay cũng tự giảm độ phân giải render trên GPU yếu để giữ ~60 fps.

## TikTok LIVE Studio

1. Ở khung **Nguồn** (Sources), bấm **+ Thêm nguồn** → chọn **Link** (một số phiên bản gọi là **Web** hoặc **Trang web**).
2. Dán URL overlay, đặt kích thước **1080 × 1920** nếu có ô kích thước.
3. Kéo nguồn cho phủ khung dọc 9:16 và đặt lên trên camera.

Ảnh minh họa (mô tả): danh sách loại nguồn gồm Camera, Màn hình, Ứng dụng, Hình ảnh, Link…; chọn Link sẽ mở hộp nhập địa chỉ web.

## Tham số URL

| Tham số                           | Tác dụng                                                      |
| --------------------------------- | ------------------------------------------------------------- |
| `token=`                          | Bắt buộc. Đổi token ở dashboard sẽ vô hiệu URL cũ.            |
| `transparent=1` / `transparent=0` | Bật/tắt nền trong suốt.                                       |
| `debug=1`                         | Hiện FPS, độ phân giải render, trạng thái kết nối.            |
| `sound=1`                         | Bật âm thanh khi có quà / bùng nổ (âm tự tạo bằng Web Audio). |
| `chat=0`                          | (Overlay Thông báo) tắt bình luận bay.                        |
| `quality=full`                    | Luôn render đủ độ phân giải, không tự giảm.                   |

## Kiểm tra nhanh

- Dashboard → **Overlay**: số "đang mở" của mỗi overlay tăng lên khi OBS đã nạp.
- Dashboard → **Giả lập** → bấm **Bình luận**: nhân vật xuất hiện trong OBS.
- Overlay hiện chữ đỏ "Token overlay không hợp lệ…" → copy lại URL mới từ dashboard.
