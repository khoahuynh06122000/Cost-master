# Thư mục kiểm tra app

Hai tầng, đúc kết từ đợt rà soát toàn app ngày 05/10/2026.

## 1. Tự kiểm hằng tuần — `kiem-tuan.mjs` (miễn phí, không dùng AI)

Chạy tự động **7h30 sáng thứ Hai** trên GitHub (`.github/workflows/kiem-tra-tuan.yml`), kết quả gửi về **Telegram riêng của Khoa** (từ 23/11/2026 — Teams cá nhân đang đổ vào nhóm Bếp). Có lỗi đỏ thì job GitHub báo thất bại.

Kiểm (chỉ đọc, không ghi gì):

| Hạng mục | Kiểm gì |
|---|---|
| Cú pháp | mọi khối script trong `index.html` + `node --check` mọi file `sw.js`, `api/*.js`, `lib/*.js`, `agent/*.mjs`, `kiem-tra/*` (quét động) |
| Máy chủ | **kiểm tĩnh** rào bảo mật đủ 10 cổng `/api` (phiên + PIN, khoá agent, cron, kết quả ảo) và `api/` ≤ 11 file · **cần mạng:** trang app mở được, bản trên web = bản trong repo, `sw.js`/manifest tải được, API thông báo có khoá VAPID |
| CSDL | mọi bảng + cột code đang dùng đều có trên Supabase; khoá công khai không đọc được dòng dữ liệu nào |
| Số liệu | app tải bảng lớn có phân trang (kiểm tĩnh) · **cần mạng + khoá service:** phiếu điều chuyển đã duyệt mà sổ lệch số dòng · dòng sổ ghi trùng · phiếu kiểm kê chờ duyệt nạp từ Excel có nhiều mã bằng 0 |
| Dữ liệu nhúng | mã vật tư trùng/rỗng, kho thiếu chữ viết tắt mã phiếu, chữ tắt trùng |
| Ngôn ngữ | từ điển tiếng Anh không có khoá rỗng, không mẫu dịch nào hỏng (tiếng Ấn bỏ từ bản 2711-08) |
| Lỗi đã biết | các lỗi thật từng gặp không được tái phát; lỗi đã phát hiện chưa sửa báo vàng |

Chạy tay trên máy: `node kiem-tra/kiem-tuan.mjs` (không có khoá service thì bỏ qua phần Số liệu).

**Sau mỗi lần sửa code:** `node kiem-tra/kiem-tuan.mjs --offline` — chỉ kiểm tĩnh trên máy, **không gọi Vercel / Supabase / Telegram**.
KHÔNG chạy bản có mạng để "thử" cổng `/api`: lệnh gọi không phiên bị coi là tấn công, máy chủ trả kết quả ảo và bắn báo động S1 (đã xảy ra 21:47 14/12/2026). Chạy tay trên GitHub: tab **Actions → Kiem tra app hang tuan → Run workflow**.

Sửa xong một lỗi trong danh sách `MAU` thì đổi `mo: true` → `mo: false` để nó canh tái phát.

## 2. Rà soát AI toàn app — `ra-soat-ai.js` (chạy khi cần)

20 agent đọc từng dòng (12 vùng code + 8 hướng quét chéo), rồi phản biện theo lô. **Không chạy tự động**: mỗi lần tốn vài triệu token và đã từng chạm giới hạn phiên.

Nên chạy trước một đợt cải tiến lớn. Cách chạy: bảo Claude *"chia lại vùng code cho `kiem-tra/ra-soat-ai.js` theo index.html hiện tại rồi chạy workflow đó"*.

Kết quả đợt đầu: `RA-SOAT-CODE-2026-10-05.md` (ngoài repo, thư mục dự án).
