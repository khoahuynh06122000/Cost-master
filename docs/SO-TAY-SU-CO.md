# Sổ tay xử lý lỗi & bài học — app Kiểm kê F&B

> File này do bot **tự xuất** từ bảng `so_tay` + `su_co` sau mỗi lượt kiểm (8h, 17h). **Đừng sửa tay** — sửa trong app:
> *Sự cố hệ thống → Sổ tay & bài học* (chỉ admin). Bài học có **dấu hiệu nhận diện** thì bot tự báo ♻️ TÁI PHÁT khi lỗi quay lại.

Cập nhật: 15:52 14/12/2026 · 10 hướng dẫn · 39 bài học · 27 sự cố 30 ngày

## Mục lục
- [Hướng dẫn xử lý](#hướng-dẫn-xử-lý)
- [Bài học đã sửa](#bài-học-đã-sửa)
- [Sự cố 30 ngày gần đây](#sự-cố-30-ngày-gần-đây)

## Hướng dẫn xử lý

### Không gửi được phiếu: "JWT expired" / phiên hết hạn

- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Hộp lỗi có chữ JWT expired hoặc PGRST301, thường sau khi máy khoá màn lâu.
- **Kiểm tra:** Lỗi ghi nhận 24 giờ: có nhiều người cùng lỗi không; họ đang chạy bản nào (bản cũ trước 3010-06 chưa có tự gia hạn).
- **Xử lý:** Bảo BP đóng hẳn app mở lại (số vẫn ở nháp, đừng nhập lại). Nếu vẫn lỗi: đăng xuất rồi đăng nhập lại.
- **Chặn tái phát:** fetchGiaHan tự gia hạn phiên một lần rồi gửi lại — đừng gỡ khi sửa phần kết nối Supabase.

### Cần quay lại bản trước gấp

- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Bản vừa đẩy gây lỗi diện rộng, chưa kịp sửa.
- **Kiểm tra:** Xác định bản cuối chạy ổn (số APP_VER, commit).
- **Xử lý:** Vercel → Deployments → bản chạy ổn → Promote to Production. Nếu bản lỗi có chạy SQL mới: chạy câu hoàn tác ghi kèm trong SQL-tong-hop.sql. Bật thông báo cho bộ phận.
- **Chặn tái phát:** Bản có SQL: ghi sẵn câu hoàn tác và dấu hiệu phải quay bản trước khi đẩy.

### Người dùng quên PIN / PIN bị khoá

- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Màn "Mã PIN đang bị khóa" sau 5 lần sai.
- **Kiểm tra:** Không cần kiểm gì thêm — khoá là đúng thiết kế.
- **Xử lý:** Người dùng bấm "Đăng nhập lại bằng mật khẩu" rồi đặt PIN mới. Quên cả mật khẩu: "Quên mật khẩu?" hoặc admin cấp lại mật khẩu.
- **Chặn tái phát:** Không tắt khoá 5 lần sai; không lưu PIN dạng đọc được ở bất kỳ đâu.

### Hàng đợi chờ gửi kẹt / chip "Mất mạng" không tắt

- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Chip mất mạng còn hiện dù có sóng; phiếu "(chờ gửi)" nằm nhiều ngày.
- **Kiểm tra:** Bấm chip để xem hàng đợi; Lỗi ghi nhận 24 giờ có lỗi máy chủ từ chối không (mục bị từ chối 3 lần thì kẹt).
- **Xử lý:** Mục bị máy chủ từ chối: đọc lý do, sửa dữ liệu rồi gửi lại hoặc nhờ BP nhập lại phần đó. KHÔNG xoá dữ liệu app trên máy BP khi còn mục chờ gửi.
- **Chặn tái phát:** Mọi lệnh ghi phải phân biệt lỗi MẠNG (xếp hàng đợi) với lỗi MÁY CHỦ TỪ CHỐI (báo ngay).

### Phiếu đã duyệt mà sổ thiếu dòng

- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Tin S1 "Phiếu đã duyệt mà sổ thiếu dòng" kèm danh sách mã chưa vào sổ.
- **Kiểm tra:** App → Nhập kho & ĐC → Toàn bộ phiếu yêu cầu → tìm mã phiếu; đối chiếu SL thực giao với sổ.
- **Xử lý:** Chèn đúng dòng còn thiếu, sao chép ngày / kho / lý do từ dòng anh em cùng phiếu (có điều kiện not exists để không chèn trùng).
- **Chặn tái phát:** Khớp mã phiếu bằng đuôi chính xác (dcLaDongSoCua), không dùng includes / like '%…%' — phiếu -2 dính phiếu gốc.

### Sổ điều chuyển ghi trùng

- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Tin S1 "Sổ điều chuyển bị ghi trùng"; kho nguồn bị trừ hai lần.
- **Kiểm tra:** App → Nhập kho & ĐC → Theo dõi sổ điều chuyển: dòng có nhãn "ghi trùng".
- **Xử lý:** Admin xoá đúng dòng thừa (nút 🗑 trên dòng ghi trùng). KHÔNG mở lại rồi duyệt lại phiếu — làm vậy ghi lại cả phiếu với ngày mới.
- **Chặn tái phát:** Nút duyệt phải khoá trong lúc ghi; ghi sổ một lệnh cả phiếu; kiểm phiếu đã duyệt / sổ đã có dòng trước khi ghi.

### Quét ảnh nhập kho không chạy

- **Mức:** 🟠 NẶNG
- **Triệu chứng:** BP báo quét ảnh lỗi; tin "Hàm máy chủ /api/ocr lỗi liên tục".
- **Kiểm tra:** Nhờ BP bấm "📋 Sao chép chi tiết lỗi". Đọc mã: chưa có khóa → khai khóa; Gemini 400/401/403 → khóa sai; 429 → hết lượt ngày; 503 → Google quá tải; 504 → ảnh quá nhiều / quá lâu.
- **Xử lý:** Bật thông báo cho bộ phận mẫu "quét ảnh" (tạm nhập Excel / gõ tay). Sửa theo đúng mã lỗi ở trên.
- **Chặn tái phát:** Không ghi cứng tên model Gemini; giữ cơ chế tự tìm model và giới hạn 54 giây trong api/ocr.js.

### Vercel vẫn chạy bản cũ / trang không mở được

- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Tin S1 "Vercel vẫn chạy bản cũ" hoặc "Trang app không mở được".
- **Kiểm tra:** Vercel → Deployments: bản mới nhất có trạng thái Error không, đọc log build.
- **Xử lý:** Lỗi build: sửa rồi đẩy lại. Cần gấp: Vercel → bản trước đó → Promote to Production (quay lại bản chạy được).
- **Chặn tái phát:** Trước khi đẩy luôn chạy kiểm cú pháp (ck.js) cho index.html và node --check cho api/*.js.

### Không ai đăng nhập được / Supabase trả 402

- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Mọi người cùng lỗi; tin S1 "Máy chủ dữ liệu không trả lời"; Supabase báo vượt hạn mức.
- **Kiểm tra:** Supabase → Usage: Egress kỳ này. Tin tóm tắt 8h mục Egress (dự báo, bảng tải nhiều nhất).
- **Xử lý:** Nâng gói Pro ngay (có hiệu lực tức thì). Bật thông báo cho bộ phận mẫu "đăng nhập".
- **Chặn tái phát:** Theo dõi dự báo Egress mỗi sáng; >80% thì xem bảng egress_ngay để giảm tải trước khi vượt.

### Bộ phận báo lỗi đã sửa rồi mà vẫn gặp

- **Mức:** 🟡 NHẸ
- **Triệu chứng:** BP báo đúng lỗi đã sửa; câu chữ trên màn khác với bản hiện tại.
- **Kiểm tra:** Hỏi số "Phiên bản" cuối thanh bên; so với APP_VER mới nhất. Tin tóm tắt 8h có mục "Phiên bản" liệt kê ai còn bản cũ.
- **Xử lý:** Điện thoại: vuốt tắt hẳn app rồi mở lại. Máy tính: Ctrl+Shift+R. Vẫn không lên thì xem Vercel đã deploy xong chưa (1–2 phút sau khi đẩy).
- **Chặn tái phát:** Mỗi lần đẩy phải tăng APP_VER. Bật thông báo cho bộ phận mẫu "phiên bản app" khi có bản sửa quan trọng.

## Bài học đã sửa

### Thanh trên app điện thoại trồi lên vùng giờ - pin, không bấm được nút

- **Sửa:** 14/12/2026 · bản `1412-12`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Mở app đã cài trên iPhone, thanh trên (nút menu, chuông, nền tối) nằm đè lên dòng giờ / sóng / pin của máy, bấm không ăn
- **Nguyên nhân gốc:** Đợt 1 giao diện mới (1412-10) cho thanh trên nổi top 10px, không cộng khoảng an toàn env(safe-area-inset-top) trong khi app chạy toàn màn (viewport-fit=cover)
- **Cách sửa:** Thanh trên, thanh bên (máy tính + ngăn kéo điện thoại) cộng env(safe-area-inset-top / bottom) vào margin và top
- **Chặn tái phát:** Mọi thứ position sticky/fixed bám mép trên hoặc mép dưới màn phải cộng env(safe-area-inset-*) — app chạy viewport-fit=cover

### Máy bộ phận không thấy kế toán trả lại bảng giải trình hoặc miễn file 0đ

- **Sửa:** 09/12/2026 · bản `0912-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kế toán trả lại bảng giải trình / bấm miễn file 0đ nhưng máy bộ phận vẫn hiện trạng thái cũ, không gõ được giải trình hoặc vẫn bị chặn gửi kiểm kê cho tới khi tải lại app.
- **Nguyên nhân gốc:** Bảng cl_kho và file_0d chỉ tải lúc mở app, không nằm trong vòng đồng bộ tăng dần 2 phút; màn giải trình dùng trạng thái trên máy.
- **Cách sửa:** Thêm clF0DongBo() hỏi dòng đổi sau mốc updated_at mỗi lượt 2 phút; mở bảng thì lấy trạng thái cl_kho từ máy chủ; trả lại bảng có điều kiện trạng thái.
- **Chặn tái phát:** Bảng mới mà nhiều người cùng thao tác thì phải nằm trong vòng đồng bộ (tăng dần theo updated_at) và màn thao tác phải đọc trạng thái mới từ máy chủ trước khi cho ghi.

### Bot kiểm tra app hằng tuần báo đỏ oan 3 tuần liền

- **Sửa:** 04/12/2026 · bản `0212-01`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Workflow "Kiem tra app hang tuan" trượt 16/11, 23/11, 30/11; harness báo agent Bộ Bot & Workflow GitHub Actions status WARN
- **Nguyên nhân gốc:** (1) Phép kiểm từ điển so khoá Anh với Ấn, mà tiếng Ấn đã bỏ từ bản 2711-08 nên chuỗi mới chỉ có bản Anh -> lệch 40. (2) Phép kiểm phân trang chỉ nhận fetchAllRows, mà từ bản 0112-01 transfers/submissions/receipts tải qua fetchCoCache (vẫn phân trang)
- **Cách sửa:** Từ điển chỉ soát bản Anh (khoá rỗng + mẫu hỏng); phân trang nhận thêm fetchCoCache khi hàm đó có fetchAllRows + .range()
- **Chặn tái phát:** Đổi cách tải bảng hoặc bỏ một ngôn ngữ thì sửa luôn phép kiểm tương ứng trong kiem-tra/kiem-tuan.mjs, chạy thử bot trên máy trước khi đẩy

### Mã mới agent SAP đã tự khai tên vẫn hiện ở "Mã mới chờ duyệt" trên máy đang mở app

- **Sửa:** 02/12/2026 · bản `0212-01`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Danh mục VT → Mã mới chờ duyệt hiện mã do agent SAP đẩy 17h (VD 10141312, 10265349, 10274008) với tên trống, bắt kế toán duyệt tay, dù tên đã có trên máy chủ
- **Nguyên nhân gốc:** Danh mục mã (materials) chỉ tải lúc mở app; từ 02/11 bỏ tải toàn bộ định kỳ nên mã agent khai giữa phiên không về máy, còn dòng nhập kho mới thì về qua đồng bộ tăng dần
- **Cách sửa:** Sau mỗi lượt đồng bộ, hỏi máy chủ đúng các mã đang thiếu tên (mỗi mã tối đa 1 lần / 30 phút), có tên thật thì ghép vào danh mục và vẽ lại (bản 0212-01)
- **Chặn tái phát:** Bảng chỉ tải lúc mở app mà dữ liệu đồng bộ tăng dần có tham chiếu tới nó thì phải có đường kéo phần thiếu giữa phiên
- **Dấu hiệu nhận diện (bot canh):** `Mã mới chờ duyệt`

### Biên bản kiểm kê ghi giờ duyệt 00:00 ngày chốt kỳ, chữ ký kế toán hiện trước giờ bộ phận gửi

- **Sửa:** 01/12/2026 · bản `0112-04`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** PDF biên bản T10: kế toán "ký lúc 00:00 25/10" trong khi bộ phận gửi phiếu 30/10 — kế toán duyệt trước khi có phiếu
- **Nguyên nhân gốc:** Duyệt biên bản ghi approved_at = 00:00 ngày chốt kỳ (lastDayVN) thay vì giờ bấm duyệt; số hóa chữ ký phiếu giấy lấy approved_at làm giờ ký
- **Cách sửa:** approved_at ghi giờ duyệt thật (bản 0112-04); 175 biên bản cũ lấy lại giờ duyệt thật từ nhật ký "Phê duyệt & khóa kỳ", sửa luôn giờ ký kế toán của 104 chữ ký số hóa
- **Chặn tái phát:** Cột thời điểm (approved_at, created_at, luc) luôn ghi giờ thật; ngày ghi nhận kỳ để ở cột kỳ / kkNgayChot, không mượn cột thời điểm

### Đối chiếu nhập kho báo lệch oan khi máy đọc ảnh gán số sang mã bên cạnh

- **Sửa:** 30/11/2026 · bản `3011-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** BP kiểm tay phiếu nhập thì đúng nhưng app báo hàng loạt mã lệch với SAP (BHARATA 20/11: 35 mã); mục từ 20–24/11 bị coi là mục cũ
- **Nguyên nhân gốc:** Máy đọc ảnh lệch dòng (số của mã này gán sang mã kế bên) nên mã nào cũng lệch dù tổng số trên phiếu khớp SAP; mốc xử lý đặt 25/11 + cắt 7 ngày
- **Cách sửa:** Trong một ngày, từ 3 mã lệch trở lên có số ảnh bằng đúng số SAP của một mã lệch khác thì xếp "Máy đọc ảnh lệch dòng", thu gọn, không bắt xử lý; gợi ý khi SAP gấp 1.000 lần (kho tổng gõ sai dấu thập phân) và khi mã trên ảnh không có trong danh mục; mốc xử lý từ 20/11, bỏ cắt 7 ngày (bản 3011-01)
- **Chặn tái phát:** So ảnh với SAP phải xét cả kiểu lỗi của máy đọc (lệch dòng, đọc nhầm mã) trước khi báo bộ phận lệch hàng
- **Dấu hiệu nhận diện (bot canh):** `Máy đọc ảnh lệch dòng`

### Phiếu ghi một mã hai dòng cùng số bị mất một dòng khi đối chiếu SAP

- **Sửa:** 29/11/2026 · bản `2911-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** NH Bulgogi_Bếp cà rốt ảnh 3 mà SAP 6 (3 + 3), tỏi 2 / SAP 4 — báo lệch dù phiếu giấy có đủ hai dòng
- **Nguyên nhân gốc:** mã dòng đối chiếu ghép ngày + mã + số lượng, hai dòng giống hệt nhau trong cùng một lần quét đè lên nhau
- **Cách sửa:** dcnGhiAnh cộng các dòng cùng ngày + mã của lần quét trước khi lưu; thêm thẻ việc "Đối chiếu ảnh phiếu ↔ SAP (mọi kho)" ở Điều chuyển của kế toán/admin: bảng mọi kho (lệch, chỉ ảnh, chờ SAP, khớp, ngày có SAP không có ảnh, ảnh gần nhất), bấm kho mở khung đối chiếu, Excel mọi kho một file
- **Chặn tái phát:** Khoá chống trùng không được dựa vào số lượng khi hai dòng hợp lệ có thể cùng số — gộp theo khoá nghiệp vụ trước rồi mới tạo khoá

### Đối chiếu ảnh phiếu với SAP báo lệch / chỉ có trên ảnh oan

- **Sửa:** 29/11/2026 · bản `2911-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Màn Nhận hàng → Đối chiếu SAP của NH BHARATA_Bếp hiện 124 mục cần xử lý (87 chỉ có trên ảnh, 37 lệch), BP rối không biết chọn số nào
- **Nguyên nhân gốc:** (1) trạng thái chốt cứng lúc lô SAP đầu tiên về, máy chủ chỉ xét lại dòng chờ SAP nên mã ở lô sau nằm im ở "chỉ có trên ảnh" (83/87 thực ra đã khớp); (2) mỗi dòng ảnh so với TỔNG SAP — phiếu ghi một mã hai dòng (bánh dày 250 + 20) bị báo lệch dù tổng bằng SAP
- **Cách sửa:** app tính lại trạng thái theo số SAP đang có (dcnTinhLai), gộp dòng ảnh cùng ngày + mã rồi so tổng; máy chủ xét lại cả chi_anh / lech và cũng cộng dòng ảnh; mỗi mục hiện giờ quét ảnh + giờ lên từng dòng SAP, đánh dấu SAP bổ sung ở lượt đẩy sau; chia mục 1-2-3, mục trước 25/11 hoặc quá 7 ngày thu gọn; nút tải Excel đối chiếu 2 sheet. BHARATA còn 0 mục cần xử lý
- **Chặn tái phát:** Trạng thái đối chiếu phải tính lại mỗi khi dữ liệu nguồn đổi, không chốt lúc ghi; so số luôn so TỔNG cùng ngày + cùng mã ở cả hai bên

### Trang Kiểm soát số liệu mở rất chậm

- **Sửa:** 28/11/2026 · bản `2811-01`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Mở tab Kiểm soát số liệu mất 7 giây trở lên, mỗi lần vẽ lại (đồng bộ 2 phút, bấm vào kho) lại đứng thêm 3 giây
- **Nguyên nhân gốc:** maAoMua() mỗi lần gọi Object.keys cả 7.436 mã danh mục chỉ để so độ dài, mà bị gọi cho từng mã trên từng bản chốt của mọi kho; bảng Sổ kho từng kho tính lại toàn bộ sổ mọi kho thay vì dùng lại kết quả vừa tính
- **Cách sửa:** maAoMua chỉ dựng lại khi số mã danh mục đổi hoặc quá 60 giây; ksTinhKho nhớ tạm theo chữ ký dữ liệu (đổi dữ liệu thì tính lại); bỏ khung "Kho chưa đủ điều kiện đối chiếu" trùng với Sổ kho từng kho và câu lặp số ở kết luận. Đo 87 kho: 7,3 giây còn 0,34 giây; số liệu giống hệt bản cũ
- **Chặn tái phát:** Hàm gọi trong vòng lặp theo mã/kho không được quét cả danh mục mỗi lần gọi; trang gọi cùng một phép tính nhiều lần phải dùng lại kết quả

### Máy còn nháp không tự cập nhật bản mới, báo mạng không ổn định và phiếu kiểm kê không lên hệ thống

- **Sửa:** 27/11/2026 · bản `2711-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Máy PC rớt mạng rồi có mạng lại, app vẫn báo "Số kiểm chưa được đưa lên hệ thống do mạng không ổn định"; phiếu kiểm kê nằm hàng đợi gần một ngày, chỉ lên khi mở lại app.
- **Nguyên nhân gốc:** Máy chạy bản cũ nên máy chủ chặn mọi lệnh ghi (CAN_CAP_NHAT). App gọi tải lại nhưng máy còn nháp nên trình duyệt bật hộp "Rời trang?" chặn tải lại; cờ _capNhatDangChay kẹt true nên không bao giờ thử lại, lỗi chặn bị hiểu là mất mạng.
- **Cách sửa:** Cất nháp rồi tải lại không hỏi (_navOK=true; nháp + hàng đợi ở localStorage). Sau 8 giây vẫn ở trang cũ, hoặc vừa tải lại mà vẫn bản cũ, thì gỡ cờ và hiện nút "Có bản mới — bấm để cập nhật".
- **Chặn tái phát:** Mọi lần tải lại do app tự gọi phải bỏ qua beforeunload và có đường thử lại; cờ "đang làm" phải có lối gỡ khi việc không xảy ra.
- **Dấu hiệu nhận diện (bot canh):** `Số kiểm chưa được đưa lên hệ thống do mạng không ổn định`

### Màn đăng nhập giật, vào app chậm

- **Sửa:** 26/11/2026 · bản `2611-08`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Màn đăng nhập trên máy văn phòng giật, rê chuột càng giật; bấm đăng nhập xong phải chờ lâu mới vào app
- **Nguyên nhân gốc:** Chế độ nhẹ chỉ bật khi đo thấy máy yếu (mấy giây đầu vẫn chạy đủ ~44 hiệu ứng toàn màn); ảnh nền vừa phóng to vừa lọc màu mỗi khung hình; nền nghiêng theo chuột vẽ lại 6 lớp toàn màn; bản 2611-04 thêm một lượt hỏi chữ ký mẫu TRƯỚC khi vào app
- **Cách sửa:** Bật login-nhe cho mọi máy, bỏ filter ảnh nền, bỏ nghiêng theo chuột; batBuocChuKy chạy sau enterApp (hộp vẽ phủ kín màn, vẫn bắt buộc)
- **Chặn tái phát:** Màn đăng nhập không dùng lớp phủ toàn màn chạy liên tục, filter hay hiệu ứng theo chuột; mọi kiểm tra thêm khi vào app chạy sau enterApp, không chặn trước

### Cảnh báo khẩn Egress Supabase tự tắt sau ngày ân hạn ghi cứng

- **Sửa:** 26/11/2026 · bản `2611-04`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Qua 29/11/2026 bot không còn báo S1 dù Egress dự báo vượt hạn mức
- **Nguyên nhân gốc:** Điều kiện S1 lệ thuộc ngày ân hạn cứng 2026-11-29 (chỉ báo khi còn 0–3 ngày)
- **Cách sửa:** S1 khi Egress thực tế ≥ 90% hạn mức hoặc dự báo > 100%; ngày ân hạn chỉ còn là chữ hiển thị (biến EGRESS_AN_HAN, không bắt buộc)
- **Chặn tái phát:** Không ghi cứng ngày hết hạn vào điều kiện cảnh báo; mốc thời gian đặt qua biến môi trường

### Hộp hồ sơ cá nhân bị cắt, không kéo xuống được khung chữ ký

- **Sửa:** 26/11/2026 · bản `2611-07`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Mở hồ sơ trên máy tính, cột trái bị cắt ngang khung Chữ ký điện tử, cuộn không được, mất nút Đóng
- **Nguyên nhân gốc:** Lưới .nsm có max-height + overflow hidden nhưng hàng lưới không giới hạn chiều cao, nên .nsm-l cao theo nội dung và overflow:auto không bao giờ kích hoạt
- **Cách sửa:** .nsm grid-template-rows minmax(0,1fr) auto + .nsm-l/.nsm-r min-height:0; dưới 640px bỏ grid-template-rows (cả hộp cuộn như cũ)
- **Chặn tái phát:** Vùng cuộn nằm trong ô lưới/flex phải có min-height:0 và hàng/cột bị giới hạn kích thước, không thì overflow:auto vô tác dụng

### Đang nhập mã PIN thì app tự xoá số, quay về số đầu

- **Sửa:** 26/11/2026 · bản `2611-09`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Nhập tới số thứ 4–5 của mã PIN thì các chấm tự xoá, phải nhập lại từ đầu
- **Nguyên nhân gốc:** Vừa đẩy bản mới thì bot nâng mốc phiên bản tối thiểu; app đang ở màn PIN bản cũ gặp lỗi CAN_CAP_NHAT / kiểm phiên bản rồi tự tải lại trang sau 1,5 giây, mất số đang nhập
- **Cách sửa:** pinQua hỏi ver_toi_thieu TRƯỚC khi hiện màn PIN, có bản mới thì tải lại ngay; nếu vẫn phải tải lại lúc đang ở màn PIN thì khoá bàn phím và báo rõ lý do
- **Chặn tái phát:** Mọi bước có thể tự tải lại trang phải chạy trước khi người dùng bắt đầu nhập liệu, không chen ngang lúc đang gõ
- **Dấu hiệu nhận diện (bot canh):** `Có bản mới — app đang tải lại`

### Bấm Phiếu PDF / Biên bản PDF mở ra mà không tải về được

- **Sửa:** 26/11/2026 · bản `2611-14`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Bấm nút PDF chỉ mở trang in, trên điện thoại và bản cài app không có cách lưu file
- **Nguyên nhân gốc:** PDF làm bằng cửa sổ in (window.print + Lưu thành PDF) — điện thoại / PWA không có bước đó, cửa sổ mới còn hay bị chặn
- **Cách sửa:** Dựng file .pdf ngay trên máy (html2canvas + jsPDF tải lười từ cdnjs), mỗi phiếu một trang A4, trang dài ngắt đúng ranh giới dòng; máy tính tải thẳng, điện thoại hiện hộp Tải về máy / Chia sẻ
- **Chặn tái phát:** Tính năng "tải file" phải ra file thật (Blob + tải về / chia sẻ), không dựa vào hộp in của trình duyệt

### Tải PDF biên bản / phiếu thì chữ ký bị mất, chỉ còn một nét nhỏ

- **Sửa:** 26/11/2026 · bản `2611-15`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Ô Đại diện kế toán / Đại diện kiểm kê trong file PDF chỉ hiện một mẩu nét (dấu <, một gạch), tên và mã băm vẫn có
- **Nguyên nhân gốc:** Chữ ký là SVG viewBox 600x220 thu nhỏ bằng CSS; html2canvas không áp viewBox nên vẽ ở kích thước gốc rồi cắt theo ô ký, chỉ còn góc trên bên trái
- **Cách sửa:** Trước khi chụp, tự vẽ từng chữ ký (Path2D) thành ảnh PNG đúng kích thước ô ký, thay vào chỗ SVG
- **Chặn tái phát:** Nội dung đưa vào html2canvas không dùng SVG có viewBox — đổi sang ảnh raster đúng kích thước trước khi chụp

### Cổng gửi thông báo nhận địa chỉ bất kỳ + vài chỗ dễ thiếu dữ liệu

- **Sửa:** 26/11/2026 · bản `2611-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** agent rà soát báo push-send không kiểm endpoint, opening_stock đọc không phân trang, model Claude sai tên, nhập kho SAP cập nhật từng dòng dễ quá 60 giây
- **Nguyên nhân gốc:** push-send gọi fetch tới mọi URL client gửi lên; opening_stock dùng select('*') một lần (cắt ở 1.000 dòng); claude-sonnet-5 không tồn tại; vòng for await tuần tự
- **Cách sửa:** push-send chỉ gửi tới máy chủ Web Push chuẩn (https, FCM/WNS/Apple/Mozilla, không cổng lạ); opening_stock qua fetchAllRows; model claude-sonnet-5-5; nhap-kho-sap chayGioi 8 lệnh song song; vercel.json thêm nosniff, X-Frame-Options SAMEORIGIN, Referrer-Policy
- **Chặn tái phát:** cổng /api gọi ra ngoài theo địa chỉ client gửi phải có danh sách cho phép; mọi bảng có thể vượt 1.000 dòng đọc qua fetchAllRows; vòng ghi Supabase trong hàm Vercel chạy song song có giới hạn

### Bot cảnh báo nhiễu vì sổ lỗi ghi cả thông báo chặn nghiệp vụ

- **Sửa:** 26/11/2026 · bản `2611-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** danh sách lỗi người dùng đầy "Phiếu đã quá hạn duyệt 48 giờ", "Kho đang kiểm kê", "Dữ liệu chưa được đưa lên… do mạng", "Script error." — không phải lỗi app
- **Nguyên nhân gốc:** ghiLoiApp ghi MỌI errBox và mọi window.onerror, kể cả hộp chặn đúng luật và lỗi script khác nguồn (trình duyệt giấu chi tiết)
- **Cách sửa:** LOI_KHONG_GHI bỏ 5 tiêu đề chặn nghiệp vụ / báo mất mạng; bỏ "Script error." không chi tiết
- **Chặn tái phát:** hộp báo chặn đúng luật thêm tiêu đề vào LOI_KHONG_GHI; sổ lỗi chỉ dành cho lỗi thật

### Bot báo cáo 8h và bot cảnh báo chạy trễ nhiều tiếng

- **Sửa:** 25/11/2026 · bản `2511-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Tin tiến độ kiểm kê 8h tới chiều; cảnh báo lỗi app trễ 4-5 tiếng
- **Nguyên nhân gốc:** Lịch tự chạy (schedule) của GitHub Actions gói miễn phí bị xếp hàng trễ 4-10 tiếng
- **Cách sửa:** api/bot.js chạy nguyên agent/report.mjs + agent/canh-bao.mjs bằng tiến trình con, gọi bằng Vercel Cron (CRON_SECRET); GitHub chỉ còn bấm tay + cập nhật sổ tay; bot ghi giờ chạy vào bao_mat_cau_hinh thay cho đọc lịch sử Actions
- **Chặn tái phát:** Việc cần đúng giờ không đặt trên lịch GitHub Actions — dùng Vercel Cron

### Hàm máy chủ dựng địa chỉ gọi nội bộ từ header Host và cổng tự hủy phiếu không xác thực

- **Sửa:** 25/11/2026 · bản `2511-02`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Agent harness báo: /api/het-han-dc không kiểm xác thực; het-han-dc / nhac-dc / mo-ky-kiem-ke lấy x-forwarded-host làm appUrl
- **Nguyên nhân gốc:** appUrl dựng từ header do người gọi tự đặt, rồi fetch(appUrl + '/api/push-send') kèm x-service-key — giả Host là lộ khóa service role; het-han-dc mở cho mọi người
- **Cách sửa:** lib/app-url.js cố định APP_URL (biến môi trường hoặc địa chỉ thật), bỏ hẳn đọc header Host; het-han-dc bắt buộc CRON_SECRET hoặc phiên đăng nhập hợp lệ, app gửi kèm token; bỏ workflow GitHub het-han-dc.yml (không có mật khẩu)
- **Chặn tái phát:** Không bao giờ dựng URL gọi đi từ header của request; mọi cổng /api phải có xác thực

### Màn nhập mã PIN giật, lag trên máy tính

- **Sửa:** 25/11/2026 · bản `2511-04`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** PC rê chuột bấm số PIN thấy màn giật, phím phản hồi chậm
- **Nguyên nhân gốc:** nền màn đăng nhập vẫn chạy đủ 60 hiệu ứng sau thẻ PIN; mỗi lần rê chuột 6 lớp nền nghiêng + vệt sáng theo chuột vẽ lại cả màn; vệt sáng mép thẻ chạy bằng left (tính lại bố cục mỗi khung), lời chào dùng clip-path + filter (chạy trên luồng chính, đúng lúc đang tải dữ liệu)
- **Cách sửa:** màn PIN gắn lớp pin-tinh: dừng hiệu ứng nền (giữ khung hình), tắt nghiêng theo chuột, ẩn sao băng và vệt sáng chuột; lcEdge chạy bằng transform; pinGlow bằng opacity; lời chào hiện từng chữ bằng opacity + transform; bỏ blur khi thẻ rời đi
- **Chặn tái phát:** hiệu ứng trên màn đăng nhập / PIN chỉ dùng transform + opacity; không animate left/width/filter/clip-path; không để hiệu ứng nền chạy sau màn cần gõ phím

### Cổng API mở cho người lạ khi thiếu cấu hình / không kiểm đăng nhập

- **Sửa:** 25/11/2026 · bản `2511-05`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** agent rà bảo mật báo /api/nhac-dc fail-open khi thiếu CRON_SECRET và /api/ocr không kiểm người gọi
- **Nguyên nhân gốc:** nhac-dc chỉ kiểm khóa khi biến CRON_SECRET có đặt; ocr nhận POST của bất kỳ ai
- **Cách sửa:** lib/xac-thuc.js (dungCron so khóa an toàn thời gian, phienHopLe hỏi Supabase /auth/v1/user); nhac-dc thiếu CRON_SECRET thì trả 503, sai khóa 401; ocr bắt buộc phiên đăng nhập, app gửi kèm access_token
- **Chặn tái phát:** mọi cổng /api phải đóng khi thiếu biến môi trường (fail-closed) và kiểm người gọi ngay dòng đầu; dùng chung lib/xac-thuc.js

### Tin kiểm tra app tuần báo sai và lọt vào nhóm Teams Bếp

- **Sửa:** 23/11/2026 · bản `2311-01`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Nhóm Teams Bếp nhận tin 'KIỂM TRA APP TUẦN… receipts vượt ngưỡng 2000' và danh sách phiếu kiểm kê cũ
- **Nguyên nhân gốc:** kiem-tuan.mjs còn so số dòng với ngưỡng 1.000/2.000 dù app đã phân trang (fetchAllRows) từ 1910-02; mục ≥30% mã bằng 0 báo lại cả phiếu đã duyệt; tin gửi qua TEAMS_PERSONAL_URL mà link đó đổ vào nhóm Bếp
- **Cách sửa:** Kiểm app có tải bảng lớn bằng fetchAllRows thay cho đếm ngưỡng; chỉ soát phiếu Chờ duyệt; tin kiểm tra tuần + báo lỗi bot 8h gửi Telegram của Khoa
- **Chặn tái phát:** Tin kỹ thuật chỉ gửi Telegram của Khoa, không qua link Teams; luật kiểm của bot phải sửa theo khi app đã sửa gốc
- **Dấu hiệu nhận diện (bot canh):** `VƯỢT ngưỡng app tải được`

### Màn đăng nhập giật, không mượt sau khi thay nền ảnh Bà Nà

- **Sửa:** 21/11/2026 · bản `2111-04`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Màn đăng nhập bản 2111-03 giật từng nhịp, hiệu ứng mây/sao không mượt
- **Nguyên nhân gốc:** 7 lớp phủ toàn màn dùng mix-blend-mode:screen và 5 lớp có filter blur 16-34px vẫn chạy animation nên GPU phải trộn + làm mờ lại cả màn mỗi khung hình; vệt sáng mây animate background-position (vẽ lại toàn màn mỗi khung); rê chuột đổi biến CSS trên #login làm tính lại kiểu cả khung đăng nhập mỗi khung hình
- **Cách sửa:** Bỏ mix-blend-mode và filter blur/drop-shadow trên lớp chuyển động (gradient vốn đã mờ; cột sáng dùng mask), vệt sáng chạy bằng transform, will-change cho lớp dịch theo chuột, JS đặt transform thẳng lên 6 lớp nền và biến đèn chuột lên đúng phần tử đèn
- **Chặn tái phát:** Hiệu ứng chạy liên tục chỉ animate transform/opacity; không đặt mix-blend-mode hay filter blur lên lớp toàn màn đang chuyển động; không đổi biến CSS trên phần tử cha lớn mỗi khung hình

### Bot báo 18 phiếu sổ thiếu dòng oan vì chỉ đọc 1.000 dòng sổ

- **Sửa:** 17/11/2026 · bản `1611-22`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Tin KHẨN 18 phiếu đã duyệt mà sổ thiếu dòng cùng lúc; tin bot tự huỷ phiếu không chạy
- **Nguyên nhân gốc:** Bot đọc transfers một lần — Supabase chỉ trả tối đa 1.000 dòng nên phần sổ còn lại bị coi là thiếu; GitHub chạy lịch mỗi giờ thực tế 5–9 tiếng một lần nhưng ngưỡng báo là 3 tiếng
- **Cách sửa:** Hàm qDu đọc đủ mọi trang (limit 1000 + offset, sắp theo khoá ổn định) cho sổ, phiếu, lỗi, Egress; ngưỡng bot tự huỷ phiếu 14 giờ
- **Chặn tái phát:** Mọi truy vấn bảng có thể quá 1.000 dòng — kể cả trong bot / agent — phải phân trang; ngưỡng giám sát lịch GitHub phải tính độ trễ thực tế

### Bot cảnh báo báo lúc 3h sáng, một phiếu báo thành nhiều tin, gắn nhầm nhãn tái phát

- **Sửa:** 17/11/2026 · bản `1611-22`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Telegram nhận tin lúc 3h sáng; một phiếu ghi trùng nhiều mã thành nhiều tin KHẨN; tin ghi đã sửa ở bản 2409-11 mà vẫn báo khẩn; bot học từ commit lỗi All object keys must match
- **Nguyên nhân gốc:** GitHub chạy lịch trễ (lịch 17h chạy lúc 3h); sổ trùng gom theo từng dòng mã thay vì theo phiếu; bài học khớp theo đầu mã dấu hiệu (so_trung|, so_thieu|) nên mọi sổ trùng / thiếu đều bị gắn tái phát; sổ lấy theo ngày ghi sổ nên phiếu ghi lùi kỳ cũ bị coi là thiếu dòng; insert nhiều bài học thiếu khoá
- **Cách sửa:** Lượt chạy theo lịch ngoài khung 7–12h và 16–21h thì bỏ qua; gom sổ trùng theo phiếu (một tin, liệt kê các mã); lấy sổ theo lúc ghi + hỏi lại sổ của đúng phiếu trước khi báo thiếu; bài học chỉ khớp câu lỗi người dùng; chuẩn hoá đủ khoá khi ghi bài học
- **Chặn tái phát:** Báo động phải gom theo đối tượng nghiệp vụ (phiếu, kho), không theo từng dòng; nhãn tái phát chỉ dùng khi đúng câu lỗi cũ quay lại; bot theo lịch phải tự kiểm khung giờ

### Bản kiểm PIN lưu trên máy có thể bị dò offline

- **Sửa:** 16/11/2026 · bản `1611-21`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Mất mạng vẫn mở app được bằng PIN kiểm trên máy; ai lấy được dữ liệu trình duyệt có thể dò ra PIN 6 số
- **Nguyên nhân gốc:** Để BP mở app lúc mất sóng, app lưu bản băm PIN trong localStorage
- **Cách sửa:** Bỏ hẳn bản kiểm trên máy (xoá kk_pin_v1 khi mở app); mất mạng hiện màn Chưa kết nối mạng, có mạng tự mở màn PIN; app đang mở rớt mạng vẫn đếm tiếp
- **Chặn tái phát:** Không lưu bất kỳ dạng nào của PIN / mật khẩu trên máy người dùng; mọi lần mở khoá phải qua máy chủ

### Ai cũng gửi được thông báo đẩy kèm đường link tuỳ ý

- **Sửa:** 16/11/2026 · bản `1611-20`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** /api/push-send nhận yêu cầu không cần đăng nhập, link có thể dẫn ra trang lừa đảo.
- **Nguyên nhân gốc:** Hàm máy chủ không kiểm người gọi, không lọc url; service worker mở mọi url.
- **Cách sửa:** Bắt buộc phiên đăng nhập hoặc khoá service role của bot; url chỉ nhận đường dẫn nội bộ; service worker chặn link khác origin.
- **Chặn tái phát:** Mọi hàm /api phải xác thực người gọi ở máy chủ; link do dữ liệu bên ngoài đưa vào phải ép về đường dẫn nội bộ.

### Lách được màn PIN khi chặn yêu cầu kiểm PIN hoặc gọi hàm bằng F12

- **Sửa:** 16/11/2026 · bản `1611-20`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Máy chưa có bản kiểm ngoại tuyến mà /api/pin lỗi thì app cho vào thẳng; 401 cũng cho qua; F12 gọi thẳng hàm là vào app.
- **Nguyên nhân gốc:** pinQua có nhánh cho qua khi không kiểm được; PIN chỉ là màn khoá phía trình duyệt, dữ liệu không đòi PIN.
- **Cách sửa:** Bỏ mọi nhánh cho qua; cổng RLS chỉ trả dữ liệu cho phiên đã nhập đúng PIN, app bắt lỗi PIN_KHOA để hỏi lại PIN.
- **Chặn tái phát:** Lớp bảo mật nào cũng phải được máy chủ cưỡng chế; nhánh lỗi của bước xác thực luôn là TỪ CHỐI.

### Mã PIN dò được bằng nhiều yêu cầu song song

- **Sửa:** 16/11/2026 · bản `1611-19`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Gửi hàng loạt yêu cầu kiểm PIN cùng lúc thì bộ đếm sai 5 lần không khoá kịp.
- **Nguyên nhân gốc:** api/pin.js đọc so_sai rồi mới ghi so_sai+1 — các yêu cầu song song cùng thấy so_sai = 0.
- **Cách sửa:** Mỗi lần thử phải tăng so_sai bằng lệnh có điều kiện rồi mới được so PIN; thử 60 yêu cầu song song chỉ so 5 lần.
- **Chặn tái phát:** Mọi bộ đếm giới hạn số lần (PIN, mật khẩu, OTP) phải giành lượt bằng cập nhật có điều kiện trên máy chủ TRƯỚC khi kiểm.

### Không gửi được phiếu vì phiên hết hạn

- **Sửa:** 30/10/2026 · bản `3010-06`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Gửi phiếu kiểm kê báo "JWT expired" sau khi điện thoại khoá màn lâu.
- **Nguyên nhân gốc:** Bộ hẹn giờ tự gia hạn phiên của supabase-js bị trình duyệt tạm dừng khi app chạy nền.
- **Cách sửa:** fetchGiaHan: gặp 401 JWT expired thì gia hạn một lần rồi gửi lại.
- **Chặn tái phát:** Không gỡ fetchGiaHan khi sửa phần khởi tạo Supabase.
- **Dấu hiệu nhận diện (bot canh):** `JWT expired`

### Quét ảnh lỗi 504 vì quá giờ — ♻️ tái phát 1 lần

- **Sửa:** 20/10/2026 · bản `2010-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Quét phiếu dài trả 504, không có lý do.
- **Nguyên nhân gốc:** Gemini 2.5/3.x mặc định "suy nghĩ" trước khi trả lời → vượt 60 giây của Vercel.
- **Cách sửa:** Hạ mức suy nghĩ theo model; mỗi lượt gọi có hạn giờ, tự trả 504 kèm lý do trước mốc 54 giây.
- **Chặn tái phát:** Giữ thinkCfg và giới hạn giờ trong api/ocr.js; phiếu dài thì chụp từng tờ.
- **Dấu hiệu nhận diện (bot canh):** `Đọc ảnh quá lâu`
- **Tái phát gần nhất:** 17:38 24/11/2026

### Nhập kho bị quét lặp nhiều lần

- **Sửa:** 19/10/2026 · bản `1910-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Cùng ngày + mã + SL lưu 5–7 lần ở 4 kho bếp.
- **Nguyên nhân gốc:** Lưu một phần mà báo lỗi đỏ (uid trùng) + không thấy hàng đã nhập (giới hạn 1.000 dòng) → BP quét lại cả phiếu.
- **Cách sửa:** Sửa uid + phân trang; thêm cột Người nhập để truy ai quét lúc nào; dọn 1.639 dòng (có bảng sao lưu).
- **Chặn tái phát:** Báo lỗi phải nói đúng phần nào đã lên máy chủ, phần nào chưa — báo sai làm người dùng nhập lại.

### Danh mục kho / nhập kho thiếu dữ liệu vì giới hạn 1.000 dòng

- **Sửa:** 19/10/2026 · bản `1910-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Lỗi trùng khoá plant_materials_pkey khi nhập kho; tồn ước tính thiếu phần nhập cũ.
- **Nguyên nhân gốc:** select('*') không phân trang — Supabase chỉ trả 1.000 dòng đầu.
- **Cách sửa:** Tải qua fetchAllRows (phân trang, sắp theo khoá ổn định).
- **Chặn tái phát:** Mọi bảng có thể quá 1.000 dòng phải đi qua fetchAllRows.
- **Dấu hiệu nhận diện (bot canh):** `plant_materials_pkey`

### Lưu nhập kho lỗi trùng khoá receipts_pkey

- **Sửa:** 16/10/2026 · bản `1610-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Thêm tất cả sau quét ảnh báo duplicate key receipts_pkey.
- **Nguyên nhân gốc:** uid() quá ngắn (5 ký tự thời gian + 2 số ngẫu nhiên) → 20 dòng cùng mili-giây trùng 89%.
- **Cách sửa:** uid mới: thời gian đầy đủ + bộ đếm + 3 ký tự ngẫu nhiên; ghi từng dòng, dòng trượt ở lại bảng xem trước.
- **Chặn tái phát:** Mã sinh ở client phải có bộ đếm tăng dần, không chỉ dựa thời gian + ngẫu nhiên ngắn.
- **Dấu hiệu nhận diện (bot canh):** `receipts_pkey`

### Lưu phân quyền làm người dùng mất sạch kho

- **Sửa:** 16/10/2026 · bản `1610-08`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Gán kho mới cho người dùng thì họ mất cả kho cũ, app vẫn báo "Đã lưu".
- **Nguyên nhân gốc:** Lưu bằng xoá rồi chèn, không kiểm lỗi chèn; kho mới chưa có trong bảng plants (khoá ngoại) nên chèn trượt.
- **Cách sửa:** Chèn phần thêm trước, lỗi thì dừng; chèn được mới gỡ phần bỏ tick. SQL thêm plants/slocs cho kho mới.
- **Chặn tái phát:** Thao tác "xoá rồi ghi lại" phải đảo thành "ghi trước, xoá sau" và kiểm error từng bước. Thêm kho vào DATA thì thêm cả plants/slocs.
- **Dấu hiệu nhận diện (bot canh):** `user_plants_plant_code_fkey`

### Hai điểm bán trùng mã phiếu điều chuyển

- **Sửa:** 24/09/2026 · bản `2409-02`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Nhiều phiếu khác hàng nhưng cùng một mã trong một ngày.
- **Nguyên nhân gốc:** nextDCId đếm phiếu nó đọc được, mà RLS giấu phiếu kho khác → hai kho cùng lấy một mã.
- **Cách sửa:** insTrReqSafe tự nhảy hậu tố khi trùng khoá + unique index trên máy chủ + mã mới mang cả hai đầu kho.
- **Chặn tái phát:** Không bao giờ cấp mã bằng cách đếm dữ liệu client đọc được; máy chủ phải có ràng buộc unique.
- **Dấu hiệu nhận diện (bot canh):** `transfer_requests_id_uniq`

### Phiếu gốc và phiếu -2 dính dòng sổ của nhau

- **Sửa:** 24/09/2026 · bản `2409-11`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Duyệt phiếu gốc bị chặn oan; xoá phiếu gốc xoá luôn dòng sổ của phiếu -2.
- **Nguyên nhân gốc:** Tìm dòng sổ bằng reason.includes(id) — mã gốc nằm trọn trong mã -2.
- **Cách sửa:** Helper dcLaDongSoCua khớp đuôi chính xác, thay 6 chỗ; máy chủ dùng like '%'||id rồi lọc lại.
- **Chặn tái phát:** Mã có hậu tố -2/-3: không so khớp bằng includes / like '%…%' / replace.

### Phiếu điều chuyển ghi sổ hai lần

- **Sửa:** 15/09/2026 · bản `1509`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Phiếu DC-1040-2017-20260915 nằm hai lần trong sổ, hàng bị trừ kho gấp đôi.
- **Nguyên nhân gốc:** Nút Duyệt không khoá trong lúc ghi; ghi từng mã mất vài giây, người duyệt bấm lại.
- **Cách sửa:** Khoá nút + cờ _dangDuyet + kiểm phiếu đã duyệt / sổ đã có dòng trước khi ghi.
- **Chặn tái phát:** Mọi nút ghi dữ liệu phải khoá trong lúc chạy; kiểm trạng thái trên máy chủ trước khi ghi.

## Sự cố 30 ngày gần đây

| Mã | Mức | Sự cố | Mở lúc | Đóng | Trạng thái |
|---|---|---|---|---|---|
| SC-1312-01 | 🟠 NẶNG | Agent nhập kho SAP chưa đẩy số ngày 12/12/2026 | 08:59 13/12/2026 | 10:14 14/12/2026 | Đã ổn lại |
| SC-1212-01 | 🟠 NẶNG | Agent nhập kho SAP chưa đẩy số ngày 11/12/2026 | 08:59 12/12/2026 | 08:59 13/12/2026 | Đã ổn lại |
| SC-1012-01 | 🟠 NẶNG | Bot báo cáo kiểm kê 8h sáng không chạy | 17:44 10/12/2026 | 10:14 14/12/2026 | Đã ổn lại |
| SC-0612-01 | 🟠 NẶNG | Agent nhập kho SAP chưa đẩy số ngày 05/12/2026 | 08:45 06/12/2026 | 17:30 06/12/2026 | Đã ổn lại |
| SC-3011-01 | 🟠 NẶNG | Egress Supabase dự báo vượt 80% hạn mức | 17:30 30/11/2026 | 08:45 02/12/2026 | Đã ổn lại |
| SC-2911-01 | 🟠 NẶNG | Agent nhập kho SAP chưa đẩy số ngày 28/11/2026 | 08:45 29/11/2026 | 17:30 29/11/2026 | Đã ổn lại |
| SC-2611-01 | 🟠 NẶNG | Nhiều người cùng gặp một lỗi (chi tiết trong app) | 17:30 26/11/2026 | 08:45 27/11/2026 | Đã ổn lại |
| SC-2411-01 | 🟠 NẶNG | Tái phát: Quét ảnh lỗi 504 vì quá giờ | 17:38 24/11/2026 | 09:09 26/11/2026 | Đã xử lý |
| SC-1711-09 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-10 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-19 | 🟠 NẶNG | Bot tự huỷ phiếu quá hạn không chạy | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-11 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-01 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-13 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-14 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-15 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-16 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-17 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-18 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-12 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-02 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-03 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-04 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-05 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-06 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-07 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
| SC-1711-08 | 🔴 KHẨN | Phiếu đã duyệt mà sổ thiếu dòng | 03:00 17/11/2026 | 08:44 17/11/2026 | Đã ổn lại |
