# Sổ tay xử lý lỗi & bài học — app Kiểm kê F&B

> File này do bot **tự xuất** từ bảng `so_tay` + `su_co` sau mỗi lượt kiểm (8h, 17h). **Đừng sửa tay** — sửa trong app:
> *Sự cố hệ thống → Sổ tay & bài học* (chỉ admin). Bài học có **dấu hiệu nhận diện** thì bot tự báo ♻️ TÁI PHÁT khi lỗi quay lại.

Cập nhật: 08:02 02/01/2027 · 10 hướng dẫn · 133 bài học · 11 sự cố 30 ngày

## Mục lục
- [Hướng dẫn xử lý](#hướng-dẫn-xử-lý)
- [Bài học đã sửa](#bài-học-đã-sửa)
- [Sự cố 30 ngày gần đây](#sự-cố-30-ngày-gần-đây)

## Hướng dẫn xử lý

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

### Bộ phận báo lỗi đã sửa rồi mà vẫn gặp

- **Mức:** 🟡 NHẸ
- **Triệu chứng:** BP báo đúng lỗi đã sửa; câu chữ trên màn khác với bản hiện tại.
- **Kiểm tra:** Hỏi số "Phiên bản" cuối thanh bên; so với APP_VER mới nhất. Tin tóm tắt 8h có mục "Phiên bản" liệt kê ai còn bản cũ.
- **Xử lý:** Điện thoại: vuốt tắt hẳn app rồi mở lại. Máy tính: Ctrl+Shift+R. Vẫn không lên thì xem Vercel đã deploy xong chưa (1–2 phút sau khi đẩy).
- **Chặn tái phát:** Mỗi lần đẩy phải tăng APP_VER. Bật thông báo cho bộ phận mẫu "phiên bản app" khi có bản sửa quan trọng.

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

### Không gửi được phiếu: "JWT expired" / phiên hết hạn

- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Hộp lỗi có chữ JWT expired hoặc PGRST301, thường sau khi máy khoá màn lâu.
- **Kiểm tra:** Lỗi ghi nhận 24 giờ: có nhiều người cùng lỗi không; họ đang chạy bản nào (bản cũ trước 3010-06 chưa có tự gia hạn).
- **Xử lý:** Bảo BP đóng hẳn app mở lại (số vẫn ở nháp, đừng nhập lại). Nếu vẫn lỗi: đăng xuất rồi đăng nhập lại.
- **Chặn tái phát:** fetchGiaHan tự gia hạn phiên một lần rồi gửi lại — đừng gỡ khi sửa phần kết nối Supabase.

## Bài học đã sửa

### Kế toán bấm tin ở chuông nhưng app dừng ở màn chọn việc

- **Sửa:** 31/12/2026 · bản `3112-03`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Admin / kế toán bấm tin "Lệch kiểm kê cần xử lý" hoặc "Phiếu điều chuyển chờ duyệt" thì chỉ tới màn Tồn đầu kỳ / Nhập kho & ĐC, phải tự tìm tiếp mục cần làm.
- **Nguyên nhân gốc:** gotoNotif ghi màn cần mở theo khoá của bộ phận (opening, dieuchuyen), trong khi kế toán / admin dùng khoá openingDash, dieuchuyenDash.
- **Cách sửa:** Người xem là kế toán / admin thì ghi thêm khoá '…Dash', như nút ở Việc của tôi.
- **Chặn tái phát:** Thêm đường mở màn mới phải thử cả vai bộ phận lẫn vai kế toán; chốt kiemMoTuChuong trong kiem-tuan chạy thật gotoNotif cho hai vai.

### Phiếu nhập kho tổng ghi máy trễ bị app từ chối, app thiếu hàng nhập so với SAP

- **Sửa:** 31/12/2026 · bản `3112-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kỳ 12 app thiếu 381 dòng nhập của 14 kho nhà hàng (bia tươi, bia lon, khăn giấy), màn thẩm định hiện "SAP có nhập thêm, app chưa có"
- **Nguyên nhân gốc:** Cổng nhập kho SAP khoá kho + kỳ ngay khi duyệt kiểm kê, trong khi kho tổng hay nhập máy trễ rồi ghi lùi ngày
- **Cách sửa:** Khoá theo chốt tồn thay cho duyệt kiểm kê; kỳ cũ hơn kỳ liền trước vẫn khoá theo kiểm kê
- **Chặn tái phát:** Sau khi đổ sổ app phải khớp SAP; chốt kiemNhapTre trong kiem-tuan; agent chênh lệch dừng khi app còn thiếu phiếu (app_thieu.py)
- **Dấu hiệu nhận diện (bot canh):** `của kho đã duyệt kiểm kê`

### App hiểu sai câu giải trình bộ phận gõ tay

- **Sửa:** 30/12/2026 · bản `3012-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Mứt gừng trả nhà cung cấp bị xếp vào chi phí tiệc, đường khách xin thêm bị đòi tờ trình, hàng dư do dùng ít bị đòi phiếu giao, bộ phận báo sai số nhập thì app không hiểu
- **Nguyên nhân gốc:** Bộ đọc chữ chỉ dò vài từ khoá chung ("khách", "cung", "nhập kho") nên câu có chữ đó đều rơi vào chi phí hoặc hàng về trước chứng từ
- **Cách sửa:** Đọc ý cụ thể trước (trả nhà cung cấp, sai số nhập, chưa có mã trên app, dùng ít hơn, khách xin thêm) rồi mới tới từ khoá chung; câu gõ tay luôn để kế toán xem, app không tự chốt
- **Chặn tái phát:** Sửa cách đọc thì sửa cả clXet (index.html) lẫn RX (de_xuat.py), chạy agent-chenh-lech/_thu/thu_doc_y.py phải khác nhau 0; ca mẫu TÁI PHÁT đọc sai ý trong kiemXetGiaiTrinh
- **Dấu hiệu nhận diện (bot canh):** `đọc sai ý`

### App nhận "dùng ít hơn định lượng" cho mã không có xuất bán

- **Sửa:** 30/12/2026 · bản `3012-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Tương cà Beer Plaza dư 11 chai, cả kỳ không có xuất bán, bộ phận ghi "dùng ít hơn" vẫn được xếp vào loại app tự chốt
- **Nguyên nhân gốc:** Luật chỉ xét dòng dư hay thiếu, không so phần dư với xuất bán của mã đó
- **Cách sửa:** Phần dư lớn hơn xuất bán thì chuyển kế toán soát lại điều chuyển, nhập; app không tự chốt, bộ phận không phải làm thêm
- **Chặn tái phát:** Mọi đề xuất giảm xuất bán phải so với xuất bán của chính mã đó trước; sửa cả clXet lẫn de_xuat.py, ca mẫu TÁI PHÁT dư nhiều hơn xuất bán trong kiemXetGiaiTrinh
- **Dấu hiệu nhận diện (bot canh):** `dư nhiều hơn xuất bán`

### Bánh, xiên nướng vẫn đòi bộ phận giải trình

- **Sửa:** 30/12/2026 · bản `3012-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Màn Giải trình chênh lệch bắt nhà hàng ghi lý do cho bánh, xiên nướng BNC (riêng Maison Kayser 50 dòng), chuông nhắc cũng đếm các dòng đó.
- **Nguyên nhân gốc:** Luật "hàng giá thành, bộ phận không giải trình" (04/12) chỉ có ở màn kế toán; màn bộ phận, nút gửi và chuông nhắc dùng danh sách chưa lọc. Croissant, Pain Au Chocolate, Danish loại 50g không có chữ "Bánh" nên sót ở cả hai bên.
- **Cách sửa:** Một hàm clGiaThanh dùng chung; bộ phận chỉ thấy clCanBP, có một dòng nói rõ bao nhiêu mã không phải giải trình. Kế toán vẫn thấy và app vẫn tự chốt để Bước 4, 5 tính xuất kho.
- **Chặn tái phát:** Luật miễn giải trình phải áp cho cả màn bộ phận, chuông nhắc và agent, không chỉ màn kế toán; đổi danh sách hàng giá thành thì sửa đủ clGiaThanh, giaThanh, la_gia_thanh. Chốt kiemGiaThanh.

### Người lưu sau đè mất kết luận giải trình của người lưu trước

- **Sửa:** 29/12/2026 · bản `2912-04`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Hai người cùng mở một kho chênh lệch để thẩm định, người bấm Lưu hoặc Áp đề xuất sau ghi đè kết luận của người trước mà cả hai không hay biết
- **Nguyên nhân gốc:** clLuuKL cập nhật cl_dong chỉ theo id, không xét dòng đã có người kết luận kể từ lúc máy này tải; clChotKho chốt theo số cũ trên máy
- **Cách sửa:** Chỉ ghi khi chot_at còn y như lúc tải; khác thì giữ kết luận mới, hiện ra và báo tên người đã kết luận. Chốt kho đọc lại số trước khi chốt
- **Chặn tái phát:** Màn nhiều người cùng sửa thì lệnh ghi phải kèm mốc giờ lúc tải và báo khi ra 0 dòng. Chốt TÁI PHÁT trong kiem-tuan, ca thử thu-ktv.js

### Kế toán định lượng thấy chênh lệch của kho nhà hàng không được gán

- **Sửa:** 29/12/2026 · bản `2912-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Tài khoản kế toán định lượng chỉ được gán kho bếp nhưng màn Giải trình chênh lệch hiện 9 kho nhà hàng cùng điểm bán (và sẽ thẩm định được khi bộ phận gửi); màn Xử lý lệch và File hàng 0đ cũng rộng như vậy
- **Nguyên nhân gốc:** clLaKT, xllLaKT và danh sách file 0đ lọc bằng allowedPlants() tức chỉ so điểm bán (plant), bỏ qua tiểu kho (sloc)
- **Cách sửa:** Gom một hàm ktTrongKho(plant, sloc) so theo kho được gán, dùng chung cho cả ba màn; admin và kế toán viên vẫn thấy hết
- **Chặn tái phát:** Phạm vi của người dùng luôn xét theo khóa kép plant + sloc; không dùng allowedPlants() để lọc dữ liệu từng kho. Chốt kiemPhamViDL trong kiem-tuan

### Bếp thấy và ghi hộ được dòng xử lý lệch của nhà hàng cùng điểm bán

- **Sửa:** 29/12/2026 · bản `2912-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Người chỉ được gán kho bếp vẫn thấy việc cần xử lý và ghi được phương án cho dòng lệch của nhà hàng cùng điểm bán
- **Nguyên nhân gốc:** xllLaBP và thẻ lệch xllCard chỉ so điểm bán (plant), bỏ qua tiểu kho (sloc)
- **Cách sửa:** So đúng plant + sloc được gán; kèm SQL PHẦN 68 (cổng dung_kho) khóa cùng luật ở máy chủ, chờ anh Khoa chạy
- **Chặn tái phát:** Kho nào người đó giải trình; mọi bộ lọc quyền theo kho phải xét khóa kép plant + sloc. Chốt kiemPhamViDL trong kiem-tuan

### Hai người cùng giải trình một dòng, người lưu sau xóa mất câu của người trước

- **Sửa:** 29/12/2026 · bản `2912-05`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Người thứ hai trong kho mở dòng đã giải trình rồi lưu thì câu của người trước mất, app chỉ còn tên người lưu cuối; phần bổ sung cho kế toán cũng vậy
- **Nguyên nhân gốc:** clLuuGT và clLuuBS ghi đè cả ô giai_trinh / bp_bo_sung, không đọc lại máy chủ và chỉ nhớ một tên người
- **Cách sửa:** Mỗi câu lưu kèm tên và giờ người ghi; câu người khác chỉ xem, mình chỉ thêm hoặc sửa phần của mình; khi lưu thì đọc lại, ghép và chỉ ghi nếu dòng chưa đổi. Tên người được bỏ ra trước khi xét giải trình, ở cả app lẫn agent PC
- **Chặn tái phát:** Ô nhiều người cùng ghi thì chỉ ghi nối kèm tên, không thay cả ô. Chốt kiemGiaiTrinhChung trong kiem-tuan, ca thử thu-chung.js

### Kho đã gửi kiểm kê nhưng phiếu ghi nhầm kỳ vẫn bị báo chưa kiểm kê

- **Sửa:** 28/12/2026 · bản `2812-04`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** NH Trú Vũ Đài gửi phiếu từ 26/12, sáng 28/12 vẫn nhận tin "chưa gửi kiểm kê kỳ 12, đã quá hạn" nên đi đếm lại từ đầu và gọi kế toán
- **Nguyên nhân gốc:** Bộ nhắc và Việc của tôi chỉ tìm phiếu đúng kỳ đang mở; phiếu ghi nhầm kỳ 01/2027 không được tìm thấy nên bị coi là chưa gửi. Phiếu đã gửi mà chưa ký thì không nơi nào nhắc
- **Cách sửa:** lib/nhac-kiem-ke.js đọc cả phiếu kỳ sau và chia 3 câu: chưa gửi, đã gửi nhưng ghi nhầm kỳ (không phải đếm lại), đã gửi nhưng chưa ký. App nói cùng ý ở Việc của tôi và thẻ phiếu, admin có việc Chuyển phiếu ghi nhầm kỳ
- **Chặn tái phát:** Trước khi báo "chưa làm" phải tìm cả phiếu ghi nhầm kỳ và phiếu chưa ký; chốt kiemHanKiemKe trong kiem-tuan.mjs thử đủ 3 trường hợp
- **Dấu hiệu nhận diện (bot canh):** `chưa gửi kiểm kê kỳ`

### Phiếu điều chuyển lập ngày 25 duyệt sau 0h bị ghi sang kỳ sau

- **Sửa:** 28/12/2026 · bản `2812-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Phiếu xin hàng lập tối 25/12, kho giao duyệt rạng sáng 26/12 thì hàng tính vào kỳ 01/2027, kỳ 12 của hai kho bị lệch đúng phần hàng đó
- **Nguyên nhân gốc:** Kỳ ghi sổ lấy theo ngày duyệt, không theo ngày lập phiếu
- **Cách sửa:** Kỳ ghi sổ mặc định theo ngày lập phiếu (dcKyGhi), thẻ duyệt và lúc ghi sổ dùng chung một hàm; kỳ đó đã chốt tồn thì mới sang kỳ hiện tại
- **Chặn tái phát:** Kỳ của phiếu điều chuyển luôn hỏi dcKyGhi, không tự tính từ ngày hôm nay; chốt kiemKhoaDC trong kiem-tuan
- **Dấu hiệu nhận diện (bot canh):** `dcKyGhi, dcDaKhoa, kỳ theo ngày duyệt`

### Bếp không up được file kiểm kê vì còn phiếu cũ gửi từ đầu tháng

- **Sửa:** 28/12/2026 · bản `2812-05`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** 4 bếp có phiếu gửi 03/12 ghi kỳ 12, sáng 28/12 vào Kiểm kê không thấy ô Up Excel nên tưởng app khoá ngày. Bếp thay file mới lên phiếu đó thì app vẫn coi là số kỳ 11, bảo quản trị "Dùng làm số kỳ 11"
- **Nguyên nhân gốc:** Mỗi kho mỗi kỳ một phiếu nên phiếu cũ che ô Up Excel, thẻ phiếu không nói đó là số cũ. kkGuiSom xét theo giờ lập phiếu, bỏ qua lần thay số sau đó
- **Cách sửa:** kkGioSo lấy giờ sửa số gần nhất; thẻ phiếu và Việc của tôi nói rõ số cũ gửi ngày nào, đưa nút Hủy số cũ, up file mới lên đầu; tin nhắc của PC chỉ đúng nút đó
- **Chặn tái phát:** Xét số trên phiếu thuộc kỳ nào phải theo lần sửa số cuối (kkGioSo), không theo giờ lập phiếu; chốt kiemPhieuNhamFile trong kiem-tuan.mjs
- **Dấu hiệu nhận diện (bot canh):** `Kho này đã có phiếu đang chờ duyệt`

### Đọc bảng khớp SAP hỏng mà app ghi 0 mã ngoài bản chốt

- **Sửa:** 26/12/2026 · bản `2612-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bước 6 không cảnh báo gì trong khi mã đổi tồn sau lúc đổ chưa hề được so.
- **Nguyên nhân gốc:** Không đọc được bảng khớp thì phép so trả rỗng, app lưu thành số 0.
- **Cách sửa:** Lưu null khi chưa so được; Bước 5 nói rõ từng kho, Bước 6 cảnh báo trước khi dựng Z57.
- **Chặn tái phát:** Không đo được thì lưu null và báo, không lưu 0.

### Từ ngày 26 app nhảy sang kỳ mới khi chưa up chốt tồn, tồn đầu kỳ hiện sai

- **Sửa:** 26/12/2026 · bản `2612-01`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Sáng 26/12 bộ phận mở Kiểm kê thấy kỳ 01/2027, tồn đầu kỳ cao hơn thật vì cộng cả tháng nhập mà chưa trừ bán; 2 kho đã gửi phiếu vào nhầm kỳ 01/2027.
- **Nguyên nhân gốc:** Kỳ mặc định lấy theo kỳ kế toán đã mở, chưa mở kỳ nào thì theo ngày hôm nay. Agent mở kỳ 12 hỏng tối 25/12 nên app lấy kỳ theo ngày, tức kỳ 01/2027.
- **Cách sửa:** Kho chưa có bản chốt tồn kỳ trước (Đã duyệt) thì vẫn ở kỳ trước, áp cho Kiểm kê, Tồn đầu kỳ và các màn tổng hợp của kế toán. Kỳ mới đã mở sổ hoặc qua ngày 15 tháng sau thì thôi giữ.
- **Chặn tái phát:** Kỳ mặc định dùng kyMacDinhKK / kyDangLam, không lấy curPeriod() cho màn có tồn đầu kỳ. Chốt kiemKyMacDinh trong kiem-tuan, E2E thu-ky.js.
- **Dấu hiệu nhận diện (bot canh):** `KK-*-20270125 tạo trong tháng 12; "+ nhập/điều chuyển 1 tháng sau đó"`

### Phiếu kiểm kê ghi nhầm kỳ sau vẫn duyệt được, không có cách chuyển về đúng kỳ

- **Sửa:** 26/12/2026 · bản `2612-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Hai phiếu đếm tháng 12 (KK-1044-2021-20270125, KK-2116-2001-20270125) nằm ở kỳ 01/2027; duyệt là khoá nhầm kỳ 01, kỳ 12 vẫn bị coi là chưa kiểm kê.
- **Nguyên nhân gốc:** Đường duyệt chỉ xét trạng thái phiếu, không so kỳ của phiếu với kỳ kho đang làm; app chưa có thao tác đổi kỳ.
- **Cách sửa:** kkSaiKy nhận ra phiếu ghi kỳ sau, hai đường duyệt đều chặn. Admin mở phiếu bấm "Chuyển về kỳ …": chép nguyên phiếu sang kỳ đúng rồi mới gỡ phiếu cũ, bộ phận ký lại ngay ở màn Kiểm kê.
- **Chặn tái phát:** Đổi kỳ phiếu phải chèn phiếu mới, đối chiếu số rồi mới xoá phiếu cũ. Chốt kiemKyMacDinh, E2E thu-doi-ky.js.
- **Dấu hiệu nhận diện (bot canh):** `KK-*-20270125 tạo trong tháng 12`

### Mở kỳ kiểm kê thiếu kho mà không ai được báo

- **Sửa:** 26/12/2026 · bản `2612-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Mở kỳ 12 xong, admin không thấy tin tổng kết nào; kho 1052-2023 chưa mở dù còn hàng.
- **Nguyên nhân gốc:** Cổng mở kỳ chỉ báo từng kho được mở. SAP báo trống giả một kho thì agent bỏ qua, máy chủ không so với kỳ trước.
- **Cách sửa:** Sau lô cuối, cổng so với kho đã mở kỳ trước (trừ kho đóng), gửi kế toán / admin một tin chuông và thông báo máy: đã mở mấy kho, còn thiếu kho nào.
- **Chặn tái phát:** Việc chạy theo lô phải có tin tổng kết kể phần thiếu, không chỉ báo phần đã làm. Chốt kiemRaoApi giữ baoTongKet.
- **Dấu hiệu nhận diện (bot canh):** `EMPTY_SKIPPED ở kho kỳ trước còn tồn`

### Bước 7 giao cả lệch kỳ trước cho bộ phận khi kế toán không chấp nhận giải trình

- **Sửa:** 26/12/2026 · bản `2612-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bộ phận chỉ thiếu 10 của kỳ này nhưng mục Lệch cần xử lý đòi 40, gồm cả 30 lệch kỳ trước hoặc phiếu điều chuyển chưa lên SAP.
- **Nguyên nhân gốc:** Dòng không chấp nhận không ghi nhận phần treo khi chốt tồn; chọn "xử luôn kỳ này" cũng không có tác dụng trên dòng đó.
- **Cách sửa:** Chốt số đưa phần lệch cũ đã chọn xử luôn vào xuất bán, giữ phần của kỳ này; Bước 7 ghi hai dòng: phần còn lại cho bộ phận, phần lệch cũ (mã dòng đuôi -T) cho kế toán.
- **Chặn tái phát:** Thêm nhánh kết luận mới thì phải thử cả ba trường hợp: chỉ lệch cũ, chỉ lệch kỳ này, và lẫn cả hai.

### App lùi về kỳ 11 sau khi đã chốt tồn kỳ 12

- **Sửa:** 26/12/2026 · bản `2612-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kho mở sổ kỳ 11 rồi bỏ dở: chốt tồn kỳ 12 xong thì màn kiểm kê quay về kỳ 11, phiếu kỳ 1 bị coi là sai kỳ.
- **Nguyên nhân gốc:** Hàm chọn kỳ lấy kỳ cũ nhất đang mở mà chưa chốt tồn, không xét kỳ sau đã xong.
- **Cách sửa:** Bỏ qua kỳ đã mở nếu nó cũ hơn kỳ liền trước, hoặc cũ hơn kỳ mới nhất đã duyệt kiểm kê / chốt tồn.
- **Chặn tái phát:** Đổi luật chọn kỳ phải thử thêm ca kho có kỳ cũ bỏ dở.

### Chuyển kỳ phiếu báo sai chuyện đã xảy ra khi rớt mạng

- **Sửa:** 26/12/2026 · bản `2612-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** App báo phiếu chưa được chuyển trong khi máy chủ đã nhận; bấm lại có thể thành hai phiếu. Kho bắt buộc hàng 0đ chuyển kỳ xong thì thiếu số 0đ mà không ai biết.
- **Nguyên nhân gốc:** Một khối bắt lỗi chung cho cả ghi, gỡ phiếu cũ và vẽ màn; không xem kết quả lúc gỡ.
- **Cách sửa:** Mỗi bước có lỗi riêng, rớt mạng thì hỏi lại máy chủ phiếu nào đang còn; không rõ thì nói không rõ. Kho bắt buộc 0đ được hỏi trước, nhắc sau và nhắn bộ phận.
- **Chặn tái phát:** Ghi nhiều bước: mỗi bước kiểm kết quả riêng, việc vẽ màn để ngoài khối ghi.

### Chuông nhắc đòi giải trình dòng bộ phận không phải làm

- **Sửa:** 26/12/2026 · bản `2612-03`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Chuông báo còn dòng chưa giải trình, mở app thì không thấy dòng nào cần ghi.
- **Nguyên nhân gốc:** Bộ đếm của chuông không biết phần lệch cũ mà app đã miễn.
- **Cách sửa:** Chuông đọc thêm phần lệch cũ và bỏ các dòng chỉ gồm phần đó; máy chủ chưa có cột thì đếm như trước.
- **Chặn tái phát:** Đổi luật dòng nào phải giải trình thì sửa cả clChiTreo (index.html) và chiTreo (lib/nhac-giai-trinh.js).

### Đếm đột xuất lấy nhầm mốc tồn đầu kỳ sau

- **Sửa:** 26/12/2026 · bản `2612-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Từ ngày 26, kho chưa chốt tồn kỳ 12 mà đếm đột xuất thì app so với tồn đầu kỳ 1 chưa có.
- **Nguyên nhân gốc:** Màn đếm đột xuất còn tính kỳ theo ngày 26.
- **Cách sửa:** Dùng kỳ kho đang làm và nhớ kỳ đó trong bản nháp.
- **Chặn tái phát:** Màn nào có tồn đầu kỳ thì dùng kyMacDinhKK / kyDangLam, không dùng curPeriod.

### Bảng khớp SAP đọc hỏng mà màn thẩm định im lặng

- **Sửa:** 26/12/2026 · bản `2612-03`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Kế toán mở kho không thấy khối SAP và app, tưởng là kho không có gì để so.
- **Nguyên nhân gốc:** Lỗi đọc và không có dữ liệu cùng cho ra ô trống.
- **Cách sửa:** Tách hai trường hợp, đọc hỏng thì hiện dòng báo. Gom hai chỗ lấy số phiếu đã trừ riêng về một hàm.
- **Chặn tái phát:** Đọc máy chủ phải xét lỗi trước dữ liệu.

### Tổng kết mở kỳ kể nhầm kho đóng cửa

- **Sửa:** 26/12/2026 · bản `2612-03`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Tin báo thiếu kho có thể gồm cả kho đã đóng cửa mà không ghi chú gì.
- **Nguyên nhân gốc:** Đọc danh sách kho đóng bị lỗi thì coi như không có kho nào đóng.
- **Cách sửa:** Đọc hỏng thì tin ghi thêm là có thể lẫn kho đóng cửa.
- **Chặn tái phát:** Không nuốt lỗi đọc thành danh sách rỗng.

### Mở kỳ kiểm kê cho cả kho đã đóng cửa khi đọc hỏng danh sách kho đóng

- **Sửa:** 26/12/2026 · bản `2612-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kho đã đóng cửa vẫn được mở kỳ và nhận tin nhắc kiểm kê.
- **Nguyên nhân gốc:** Lỗi đọc bảng kho_dong bị nuốt thành danh sách rỗng nên app coi như không có kho nào đóng.
- **Cách sửa:** Đọc hỏng thì dừng cả lượt và trả lỗi như ba bảng đọc cùng lúc với nó, chưa ghi kho nào.
- **Chặn tái phát:** Bảng dùng để CHẶN mà đọc hỏng thì phải dừng, không được coi là rỗng.

### Tồn đầu kỳ 12 của các bếp sai do phiếu T11 nhầm file

- **Sửa:** 26/12/2026 · bản `2612-04`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Nhiều bếp báo tồn đầu kỳ 12 sai, chỉ còn 12 mã, và không gửi được phiếu kiểm kê kỳ 12
- **Nguyên nhân gốc:** 5 bếp nạp cùng một file Excel 12 dòng cho kỳ 11, app không so với phiếu của kho khác nên duyệt lọt cả 5; 4 bếp gửi lại số T11 đúng ngày 03/12 nhưng kỳ 11 đã khoá nên app ghi thành kỳ 12, vừa không sửa được tồn đầu vừa chiếm chỗ phiếu kỳ 12
- **Cách sửa:** kkTrungKho chặn nạp và duyệt phiếu giống hệt phiếu kho khác cùng kỳ; kkGuiSom nhận ra phiếu gửi khi kỳ chưa kết thúc và chặn duyệt; admin có nút "Dùng làm số kỳ trước" đưa số vào phiếu kỳ trước để duyệt lại
- **Chặn tái phát:** Trước khi duyệt phiếu phải qua kkCauChan (sai kỳ, gửi sớm, trùng kho khác); chốt kiemPhieuNhamFile trong kiem-tuan
- **Dấu hiệu nhận diện (bot canh):** `KK-1040-2016-20261125, KK-1049-2032-20261125, KK-1046-2024-20261125, KK-2255-2002-20261125, KK-2116-2000-20261125`

### Kế toán trả bảng giải trình mà bộ phận vừa nhận đã bị báo quá hạn

- **Sửa:** 25/12/2026 · bản `2512-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bảng trả lại vẫn mang hạn cũ, app và tin nhắc 17h ghi "đã quá hạn" dù bộ phận mới nhận lại.
- **Nguyên nhân gốc:** clDoiTT chỉ đổi trạng thái, không đụng hạn.
- **Cách sửa:** Hạn cũ đã qua thì cho tới hết ngày mai, ghi hạn trong tin báo bộ phận.
- **Chặn tái phát:** Trả việc lại cho bộ phận phải kèm hạn còn hiệu lực.
- **Dấu hiệu nhận diện (bot canh):** `hanMoi`

### Báo cáo xuất kho và danh sách file chốt cuối hiện như chưa có khi đọc lỗi

- **Sửa:** 25/12/2026 · bản `2512-04`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Mạng chập thì báo cáo xuất kho theo kỳ hiện mọi kho chưa chốt, thẻ file chốt cuối mời dựng lại dù file đã có.
- **Nguyên nhân gốc:** Đọc cl_chot / cl_file_final lỗi thì thay bằng danh sách rỗng.
- **Cách sửa:** Báo chưa đọc được, mời bấm Tải lại. Kèm mốc ngày từng bước trên thanh tiến trình chốt tháng.
- **Chặn tái phát:** Đọc Supabase lỗi phải nói lỗi, không thay bằng danh sách rỗng.
- **Dấu hiệu nhận diện (bot canh):** `Chưa đọc được bản chốt số`

### Đọc chứng từ hoặc giải trình lỗi mà app coi như bộ phận chưa nộp

- **Sửa:** 25/12/2026 · bản `2512-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Mạng chập lúc kế toán mở kho thì app hiện như chưa có chứng từ, dễ đòi bộ phận nộp lại; file chốt cuối trống sheet Thẩm định; mục lệch cần xử lý mất lời giải trình.
- **Nguyên nhân gốc:** clTai chỉ xét lỗi của cl_dong, bỏ qua lỗi của cl_chung_tu; ctDungFinal và ctGhi bắt lỗi rồi đi tiếp với danh sách rỗng.
- **Cách sửa:** clTai báo lỗi khi không đọc được chứng từ; dựng file chốt cuối và ghi chốt tồn dừng lại, đọc giải trình trước khi ghi bất cứ gì.
- **Chặn tái phát:** Mọi lần đọc Supabase phải xét error; không được thay lỗi bằng danh sách rỗng.
- **Dấu hiệu nhận diện (bot canh):** `cl_chung_tu`

### Bước 7 báo đã ghi chốt tồn dù có phần ghi hụt

- **Sửa:** 25/12/2026 · bản `2512-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** App báo "Đã ghi chốt tồn" nhưng dòng lệch cũ vẫn còn, hoặc kho vẫn hiện chưa chốt.
- **Nguyên nhân gốc:** Lệnh xoá xu_ly_lech chỉ xét error, lệnh lưu dấu ghi_at bị lỗi thì bỏ qua.
- **Cách sửa:** Đếm số dòng thật ở cả hai lệnh, thiếu thì báo "Chưa ghi trọn" để bấm Ghi lại.
- **Chặn tái phát:** Mọi lệnh ghi / xoá phải so số dòng trả về với số dòng định ghi.
- **Dấu hiệu nhận diện (bot canh):** `chưa ghi được dấu đã chốt tồn`

### Phiếu điều chuyển lập trước 7h sáng bị ghi lùi một ngày trong dòng Z55

- **Sửa:** 25/12/2026 · bản `2512-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Ngày điều chuyển app gợi ý sớm hơn ngày lập phiếu một ngày.
- **Nguyên nhân gốc:** Cắt 10 ký tự đầu của created_at, là giờ UTC.
- **Cách sửa:** Dùng ngayLapPhieu() như các màn khác; agent de_xuat.py sửa cùng cách.
- **Chặn tái phát:** Không cắt chuỗi giờ máy chủ để lấy ngày.
- **Dấu hiệu nhận diện (bot canh):** `createdAt slice(0,10)`

### Duyệt cấp lại mã PIN gặp lỗi giữa chừng mà lượt duyệt vẫn có hiệu lực

- **Sửa:** 24/12/2026 · bản `2412-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Admin thấy báo chưa có gì thay đổi nhưng người dùng vẫn đặt được PIN mới trong 24 giờ, bấm lại thì báo đã xử lý.
- **Nguyên nhân gốc:** Ghi lượt duyệt trước rồi mới đóng phiên cũ và ghi nhật ký; lượt duyệt và việc mở khoá bằng PIN cũ không ghi kèm điều kiện.
- **Cách sửa:** Đóng phiên trước rồi mới duyệt; đặt PIN phải giành được lượt duyệt; PIN cũ chỉ mở khoá khi còn đúng lượt thử vừa đếm.
- **Chặn tái phát:** Lệnh ghi quyết định quyền phải là bước cuối và kèm điều kiện trạng thái vừa đọc; chốt ở kiem-tuan mục rào API.

### Phiếu điều chuyển đã lên SAP vẫn mở lại hoặc chuyển thêm lần nữa được nếu màn mở từ trước

- **Sửa:** 24/12/2026 · bản `2412-02`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Mở app trước lúc agent chuyển phiếu thì app vẫn cho mở lại, xoá, hoặc đánh dấu tay đè mất số chứng từ SAP; dòng Z55 trùng phiếu chỉ có cảnh báo.
- **Nguyên nhân gốc:** Các chốt chặn đọc bản phiếu đang nằm trên máy, không hỏi lại máy chủ; file Z55 không xét dấu đã chuyển SAP.
- **Cách sửa:** Thêm dcDocLaiHT đọc lại dấu SAP trước mỗi thao tác, không hỏi được thì dừng; ghi dấu kèm điều kiện ghi chú chưa đổi; khoá dòng Z55 có phiếu đã chuyển. Kèm lời khoá PIN đúng nguyên nhân.
- **Chặn tái phát:** Thao tác có thể gây chuyển SAP hai lần phải đọc lại máy chủ ngay trước khi ghi; chốt trong kiem-tuan mục điều chuyển sau giải trình.

### Quên mã PIN thì tự đặt lại được chỉ bằng mật khẩu

- **Sửa:** 24/12/2026 · bản `2412-02`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Bấm "Quên mã PIN?" rồi đăng nhập lại là đặt được mã PIN mới ngay, không ai duyệt; ai biết mật khẩu của người khác thì qua luôn lớp PIN và ký được chứng từ.
- **Nguyên nhân gốc:** api/pin.js (action dat) chỉ đòi vừa đăng nhập bằng mật khẩu trong 10 phút, nên lớp thứ hai dựa hoàn toàn vào lớp thứ nhất.
- **Cách sửa:** Quên PIN hoặc sai 5 lần thì gửi yêu cầu về admin (lib/pin-xin.js, SQL PHẦN 65). Admin duyệt thì mới đặt được, hạn 24 giờ, dùng một lần, vẫn phải đăng nhập bằng mật khẩu. Admin không thấy mã PIN. Chưa chạy SQL thì giữ luồng cũ để không khoá người dùng.
- **Chặn tái phát:** Máy chủ chặn đặt lại PIN khi chưa có lượt duyệt; chốt kiemRaoApi kiểm dòng can_duyet. Không để lớp bảo vệ thứ hai mở lại được chỉ bằng lớp thứ nhất.
- **Dấu hiệu nhận diện (bot canh):** `can_duyet`

### Hàng SAP tính hộp / gói bị xuất theo kg

- **Sửa:** 24/12/2026 · bản `2412-02`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Kỳ 11 trà 250 g/hộp bán 18 ly phải xuất 0,36 hộp nhưng xuất 0,09
- **Nguyên nhân gốc:** Bộ phận đếm và giải trình theo kg; bước thẩm định sửa số xuất bán theo kg, luật chỉnh lệch về 0 và tự chốt dòng dư trừ tiếp vào xuất bán
- **Cách sửa:** Agent quy số đếm kg về hộp trước khi so (kiem_dvt.py), dựng Z57 giữ lại dòng nghi sai đơn vị; app không tự chốt dòng có ghi chú quy đơn vị
- **Chặn tái phát:** Số xuất bán luôn theo ĐVT SAP; BP nêu kg thì quy số kiểm kê ra hộp, không hạ xuất bán theo kg
- **Dấu hiệu nhận diện (bot canh):** `Kiểm kê BP ghi … kg → quy … HOP`

### Robot và video hướng dẫn sai so với app, nhất là phần quên mã PIN

- **Sửa:** 24/12/2026 · bản `2412-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Video chỉ bấm Quên mã PIN rồi đăng nhập lại là đặt PIN mới; hướng dẫn ghi tay hàng SAP đã tự đẩy; tên nút, vị trí nút không giống màn thật; màn chờ duyệt bảo liên hệ Kế toán trưởng.
- **Nguyên nhân gốc:** Lời hướng dẫn viết theo tài liệu cũ và thẻ chữ, không quay từ màn đang chạy nên app đổi mà hướng dẫn không đổi.
- **Cách sửa:** Quay lại màn thật bằng số liệu bịa, viết lại lời video và câu trả lời theo bản 2412-02, thu lại giọng; màn chờ duyệt ghi gọi anh Khoa.
- **Chặn tái phát:** Đổi luồng màn hình phải sửa kien-thuc.js, bai-video.js, quay lại màn rồi chạy lap.sh; kiem-tuan soát tên mục menu, lời quên PIN và giọng còn thiếu.

### Giải trình lệch do điều chuyển bị đòi sai chứng từ

- **Sửa:** 24/12/2026 · bản `2312-09`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bộ phận chọn "Đã chuyển cho kho khác" thì app đòi phiếu điều chuyển, chưa có thì bảo lập phiếu trên app; kho đã mở kỳ nên app lại chặn lập phiếu, bộ phận không làm được.
- **Nguyên nhân gốc:** Câu nhắc viết theo thời còn phiếu giấy, không tính tới việc điều chuyển đã số hoá và luật khóa điều chuyển khi mở kỳ.
- **Cách sửa:** Đổi câu nhắc và yêu cầu bổ sung sang ảnh sổ theo dõi hàng của bộ phận (xSoTheoDoi), khớp so_theo_doi trong de_xuat.py. Có mã phiếu đã duyệt trên app thì vẫn nhận.
- **Chặn tái phát:** Trước khi bảo người dùng làm bước gì, kiểm app có cho làm bước đó ở đúng thời điểm ấy không. kiemXetGiaiTrinh chặn câu "Lập phiếu điều chuyển" quay lại.

### Chốt tháng có thể dựng lại dòng đã đẩy SAP hoặc dùng bản chốt đã cũ

- **Sửa:** 24/12/2026 · bản `2412-01`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Mất mạng lúc đọc lịch sử SAP hoặc đổi kết luận sau khi chốt số thì app vẫn cho dựng Z55 / Z57, dễ thành ghi hai lần hoặc sai số xuất bán
- **Nguyên nhân gốc:** Các bước không đọc lại lịch sử đẩy SAP và không so lại bảng thẩm định ngay trước khi dựng; lỗi đọc bị coi như chưa đẩy gì
- **Cách sửa:** Mỗi bước đọc lại lịch sử SAP và bảng thẩm định, đọc lỗi thì dừng; dòng đã post bị khóa, lần post chưa rõ kết quả phải kiểm MB51, làm lại phải gõ HUY
- **Chặn tái phát:** Mọi nút dựng file SAP phải qua sapSoMoi / xkChoLam / csKiemTD; kiem-tuan có kiemChotThang canh từng cổng
- **Dấu hiệu nhận diện (bot canh):** `Chưa đọc được lịch sử đẩy SAP`

### Robot trợ lý che nút bấm trên điện thoại hẹp

- **Sửa:** 24/12/2026 · bản `2312-10`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Màn rộng 360, robot đè 25-39% nút "+" ở màn đếm kho và nút Excel cuối màn Kiểm kê tuần, cuộn hết cỡ vẫn vướng.
- **Nguyên nhân gốc:** Robot đứng cố định góc phải, chỉ né thanh nút dính đáy, không xét nút nằm trong danh sách.
- **Cách sửa:** Dò phần tử dưới chân robot khi cuộn và mỗi nửa giây; vướng thì trượt vào mép phải trong 0,16 giây.
- **Chặn tái phát:** Vật nổi trên màn phải thử ở bề rộng 360 với thu-che.js cho mọi vai; kiemTroLy chặn việc gỡ phần né.

### App báo không có phiếu trong khi bộ phận có phiếu quá hạn chưa ai duyệt

- **Sửa:** 24/12/2026 · bản `2412-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bộ phận ghi đã chuyển kho khác, trên app có phiếu bị hủy vì quá 48 giờ, nhưng màn thẩm định không nhắc tới phiếu đó
- **Nguyên nhân gốc:** Phiếu chờ duyệt và phiếu bị từ chối có cột period rỗng, bộ xét lại lọc phiếu theo cột này
- **Cách sửa:** Lọc bằng kyPhieuDC, thiếu period thì tính kỳ theo ngày lập phiếu
- **Chặn tái phát:** Lọc transfer_requests theo kỳ phải dùng kyPhieuDC, không so r.period; ca mẫu trong kiemXetGiaiTrinh để period rỗng như máy chủ thật
- **Dấu hiệu nhận diện (bot canh):** `Không có phiếu trên app`

### Áp số SAP đẩy hàng 0đ của bia tươi 1901, Lễ Hội Bia vượt số gốc

- **Sửa:** 23/12/2026 · bản `2312-07`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kho dư bia lúc chốt, sau đó SAP có thêm nhập; bấm Áp số SAP thì hàng 0đ tăng quá số bộ phận khai (gốc 100, chốt 90, áp xong ra 120) thay vì phần thiếu vào xuất bán.
- **Nguyên nhân gốc:** csTinhDong cộng phần SAP đổi vào hàng 0đ cho mọi dòng có cờ v0 theo luật Beer Plaza, không biết đang tính kho nào; số xem trước lại tính bằng công thức riêng.
- **Cách sửa:** Hàm csPhan chung cho lúc chốt, xem trước và áp số SAP, luôn tính từ số gốc (h00, xb0); kho lấy từ plant_code, sloc_code của bản chốt. Dư quá hàng 0đ thì 0đ về 0, phần còn lại trừ xuất bán.
- **Chặn tái phát:** kiemChotBia thử 5 nhóm ca và quét 2.404 ca, xem trước phải bằng số áp, áp nhiều lần ra một kết quả. Luật riêng từng kho phải tra theo kho, không suy từ cờ của dòng.
- **Dấu hiệu nhận diện (bot canh):** `hàng 0đ sau Áp số SAP lớn hơn h00 ở 2329-1000, 1048-2025`

### Robot trợ lý bị bóp méo trên điện thoại

- **Sửa:** 23/12/2026 · bản `2312-09`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Vào app qua màn PIN, robot ở góc dưới phải bị bóp hẹp ngang, đầu dài ra
- **Nguyên nhân gốc:** Robot được dựng lúc app còn ẩn sau màn PIN nên đo khung ra 0, giữ khung vẽ mặc định 300x150; khi hiện ra không đo lại nên hình bị ép vào ô gần vuông
- **Cách sửa:** Khung vẽ tự đo lại bằng ResizeObserver mỗi khi kích thước thật đổi, kèm nhịp kiểm sẵn có làm dự phòng
- **Chặn tái phát:** Thứ gì đo kích thước lúc dựng thì phải đo lại khi hiện ra; bài thử robot phải so tỉ lệ khung vẽ với khung hiện, cả sau khi ẩn rồi mở (thu-meo.js), kiemTroLy chặn bản thiếu tự đo lại

### Kho bắt buộc hàng 0đ vẫn gửi được kiểm kê khi danh sách kho tải trượt

- **Sửa:** 23/12/2026 · bản `2312-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Mạng chập chờn lúc mở app thì kho phải nạp file 0đ không thấy thẻ nhắc và gửi được kiểm kê khi chưa nạp
- **Nguyên nhân gốc:** Bảng kho_0d tải lỗi thì danh sách để trống, app hiểu là không kho nào bắt buộc
- **Cách sửa:** Nhớ danh sách lần tải gần nhất trên máy, tải trượt thì dùng bản đã nhớ
- **Chặn tái phát:** Danh sách dùng để CHẶN mà tải lỗi thì phải dùng bản đã biết gần nhất, không được coi là rỗng; kiem0d trong kiem-tuan canh việc này
- **Dấu hiệu nhận diện (bot canh):** `kho_0d`

### Mở app lúc mất sóng thì màn Kiểm kê tự chọn kỳ cũ đã duyệt

- **Sửa:** 23/12/2026 · bản `2312-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kho mở app khi không có mạng, màn đếm hiện kỳ 10 trong khi đang là kỳ 12, dễ đếm nhầm vào kỳ cũ
- **Nguyên nhân gốc:** snapSave nhớ sổ mở (count_lists) của mọi kỳ nhưng chỉ nhớ phiếu của 2 kỳ gần nhất, nên kỳ cũ đã duyệt không còn phiếu bị hiểu là đang mở
- **Cách sửa:** Bản nhớ trên máy bỏ sổ mở của kỳ cũ đã duyệt; kỳ cũ chưa duyệt vẫn giữ
- **Chặn tái phát:** Cắt bớt dữ liệu trong bản nhớ ngoại tuyến phải cắt đồng bộ các bảng liên quan; kiem-tuan (kiem0d) chạy thử snapSave

### Mở app lúc mất sóng thì kho bắt buộc hàng 0đ vẫn gửi được kiểm kê

- **Sửa:** 23/12/2026 · bản `2312-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kho chưa có số hàng 0đ, mở app khi không có mạng rồi gửi thì phiếu vẫn vào hàng đợi và lên hệ thống
- **Nguyên nhân gốc:** Danh sách kho bắt buộc và tình trạng 0đ không nằm trong bản nhớ ngoại tuyến, danh sách trống bị hiểu là không kho nào bắt buộc
- **Cách sửa:** Nhớ cả hai trên máy (kk_kho0d_v2), dùng lại khi tải trượt hoặc mở ngoại tuyến
- **Chặn tái phát:** Điều kiện chặn gửi phải có trong bản nhớ ngoại tuyến; chưa biết thì chặn, không cho qua; kiem-tuan (kiem0d) thử nhánh mất sóng

### Chốt số trừ bia tươi dư vào xuất bán thay vì cột hàng 0đ

- **Sửa:** 23/12/2026 · bản `2312-05`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bia tươi dư được chấp nhận ở NH 1901 / Lễ Hội Bia / Beer Plaza thì bước Chốt số giảm xuất bán, trong khi câu trả lời cho bộ phận ghi "KT chỉnh cột hàng 0đ"; file Z57 giảm nhầm phần bán thường
- **Nguyên nhân gốc:** csTinh dồn mọi chênh lệch được chấp nhận vào xuất bán, không có nhánh cho kho có bia 0đ
- **Cách sửa:** Thêm CS_0D + xBiaTuoi; bia tươi 3 kho chỉnh h0 (Beer Plaza cả dư lẫn thiếu, 1901 và Lễ Hội Bia chỉ phần dư), áp số SAP cũng tính lại h0; bảng chốt số hiện cột Hàng 0đ
- **Chặn tái phát:** Đổi câu phản hồi giải trình thì soát luôn csTinh có làm đúng câu đó; kiemChotBia trong kiem-tuan chạy thật csTinh / csApSap
- **Dấu hiệu nhận diện (bot canh):** `TÁI PHÁT: chốt số bia tươi sai cột`

### Áp số SAP xong thì file chốt cuối không báo cũ và còn chênh lệch giả

- **Sửa:** 23/12/2026 · bản `2312-06`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bước 5 áp số SAP làm hàng 0đ đổi nhưng app không nhắc dựng lại file chốt cuối; dựng lại thì file vẫn hiện chênh lệch dù app đã về 0
- **Nguyên nhân gốc:** ctBam không tính cột h0; bản chốt không ghi phần tồn đầu / nhập / điều chuyển mà SAP đổi nên file giữ số cũ
- **Cách sửa:** ctBam tính h0 (dòng có v0) và phần SAP đổi; csApSap ghi r.ap, dung_final.py cộng vào đúng cột
- **Chặn tái phát:** Thêm trường làm đổi bản chốt thì phải thêm vào ctBam và dung_final.py; kiemChotBia thử áp số SAP

### Bia Beer Plaza đã xử lý hết bằng Z55 / hàng tiệc mà SAP đổi số thì bán thường bị đổi

- **Sửa:** 23/12/2026 · bản `2312-06`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Áp số SAP cộng phần đổi vào xuất bán (01) thay vì hàng 0đ về bếp (02)
- **Nguyên nhân gốc:** csTinh chỉ gắn cờ v0 khi có phần dư phải chỉnh, dòng Z55 vừa đủ không có cờ
- **Cách sửa:** Dòng bia Beer Plaza được chấp nhận luôn gắn v0 và h00
- **Chặn tái phát:** kiemChotBia thử Z55 vừa đủ rồi áp số SAP

### Sheet hàng 0đ tên "T.12.25" bị nhận là tháng 12 năm nay

- **Sửa:** 23/12/2026 · bản `2312-06`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** File gộp nhiều năm, năm ghi hai số thì app đọc nhầm số năm ngoái, hoặc báo trùng sheet
- **Nguyên nhân gốc:** f0dTimSheet chỉ hiểu năm ghi đủ bốn số
- **Cách sửa:** Có hai số đứng ngay sau tháng thì phải đúng năm của kỳ
- **Chặn tái phát:** kiem0d thử T.12.25 và T.12.26

### Xác nhận số hàng 0đ cho kỳ cũ báo xong nhưng kho vẫn bị chặn

- **Sửa:** 23/12/2026 · bản `2312-06`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Kế toán nhập giúp số 0đ kỳ trước 12/2026, app báo gửi được kiểm kê mà nút gửi vẫn khóa; file gốc kỳ cũ bị xóa theo
- **Nguyên nhân gốc:** f0dCo của kỳ cũ chỉ nhận file; f0dXacNhan luôn ghi du_lieu rỗng
- **Cách sửa:** Có số đã xác nhận là đủ ở mọi kỳ; kỳ cũ giữ nguyên file gốc. Miễn kho thì báo rõ agent còn chờ số 0đ; hết chỗ lưu nháp thì báo
- **Chặn tái phát:** Đổi cách lưu phải thử cả kỳ cũ lẫn kỳ mới

### Thẻ trích trước tải lại đè mất số vé đang gõ

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Đang gõ số vé thì màn tự vẽ lại, số vừa gõ và file giá vừa chọn biến mất
- **Nguyên nhân gốc:** ttTai() gán thẳng số của agent vào ô nhập sau mỗi 60 giây hoặc khi có thông báo mới
- **Cách sửa:** đánh dấu đang sửa (_tt.sua), tải lại không đè; giữ file đã chọn; đổi tháng thì hỏi trước; đang gõ thì không tự vẽ lại
- **Chặn tái phát:** màn có ô nhập mà tự tải lại phải có cờ đang sửa trước khi gán dữ liệu mới

### Điều chuyển theo giải trình lấy sai ngày và sai kho

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Dòng dư "Đã nhận hàng nhưng sổ chưa ghi nhập": máy điền ngày 25 thay vì ngày bộ phận chọn; chọn Kho tổng thì máy đoán ra một kho khác
- **Nguyên nhân gốc:** chỉ lý do chuyển đi được đọc theo ô, còn lại dò chữ: mã kho (2240-2000) bị đọc thành ngày
- **Cách sửa:** cả 4 lý do có kho đọc thẳng kho, ngày, số lượng đã chọn; đã chọn kho thì không đoán theo tên
- **Chặn tái phát:** câu có cấu trúc (gtTach) thì lấy đúng ô, chỉ dò chữ với câu gõ tay kiểu cũ

### Áp đề xuất cho dòng bộ phận giải trình lại vẫn giữ phân loại và phiếu điều chuyển cũ

- **Sửa:** 22/12/2026 · bản `2212-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Dòng từng được phân loại "Điều chuyển đi", trả lại, bộ phận viết lại lý do khác (vd xả vòi bia). Áp đề xuất xong nhãn mới đúng nhưng dòng vẫn nằm trong file Z55 và chốt số vẫn cộng điều chuyển cũ; "Lấy theo đề xuất" cũng giữ câu phản hồi cũ.
- **Nguyên nhân gốc:** plDX bỏ qua mọi dòng đã có phân loại, không phân biệt phân loại đó thuộc lần kết luận trước khi bộ phận viết lại.
- **Cách sửa:** Dòng viết lại sau kết luận thì thay phân loại theo đề xuất mới, đề xuất không có thì xoá trắng cả phan_loai và dc; "Lấy theo đề xuất" thay chữ cũ, giữ chữ kế toán vừa gõ.
- **Chặn tái phát:** Khi giải trình đổi sau lần kết luận, mọi trường suy ra từ câu cũ (nhãn, phản hồi, phân loại, dc) phải tính lại cùng nhau.
- **Dấu hiệu nhận diện (bot canh):** `phan_loai=dieu_chuyen trên dòng có giai_trinh không nói tới điều chuyển`

### Bàn giao ca báo đã tự lưu mà thoát app là mất số

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Màn hiện "Đã tự lưu", bấm Lưu nháp báo đã lưu; app tải lại hoặc cập nhật là mất hết số đếm của ca
- **Nguyên nhân gốc:** số chỉ nằm trong bộ nhớ tạm, không ghi xuống máy
- **Cách sửa:** lưu nháp xuống máy theo từng người, mở lại màn là còn; máy hết chỗ thì báo chưa lưu được
- **Chặn tái phát:** chỉ báo "đã lưu" sau khi lệnh ghi thật sự chạy xong

### Hộp hỏi gửi giải trình gọi nhầm dòng bị trả lại là chưa giải trình

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Bộ phận đã giải trình mà app báo "chưa có giải trình"; thẻ xử lý lệch đang lọc vẫn hiện số tổng
- **Nguyên nhân gốc:** gộp hai loại dòng vào một câu; nhãn thẻ không theo bộ lọc
- **Cách sửa:** tách riêng dòng bị trả lại chưa bổ sung; nhãn thẻ đếm theo bộ lọc
- **Chặn tái phát:** câu báo số lượng phải đúng loại dòng đang đếm

### Dòng nhập kho hiện hai lần sau khi lưu

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Thỉnh thoảng danh sách nhập kho có hai dòng giống nhau, cộng gấp đôi tới khi tải lại app
- **Nguyên nhân gốc:** đồng bộ nền kéo dòng mới về trong lúc chờ lệnh ghi trả lời, rồi app thêm lần nữa
- **Cách sửa:** rcThem() thay dòng cùng mã thay vì thêm; dùng ở mọi đường nhập kho
- **Chặn tái phát:** thêm vào danh sách trên máy sau một lệnh chờ mạng phải xét trùng mã dòng

### Nút gợi ý phương án xoá chữ bộ phận đang gõ

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Xử lý lệch: đã gõ phương án, bấm nút gợi ý thì chữ cũ mất
- **Nguyên nhân gốc:** nút gán đè cả ô
- **Cách sửa:** ô trống hoặc đang là gợi ý khác thì thay, có chữ thì nối thêm dòng
- **Chặn tái phát:** nút điền sẵn không được đè chữ người dùng đã gõ

### Nút Lên đầu trang bấm không chạy

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Bấm mũi tên lên ở thanh bên, trang đứng yên
- **Nguyên nhân gốc:** phần cuộn là body, bản sửa trước chỉ bắt scrollTo(0,0), nút này gọi scrollTo({top:0})
- **Cách sửa:** hàm bọc window.scrollTo xử lý cả dạng đối tượng
- **Chặn tái phát:** cuộn trang luôn gọi window.scrollTo để qua hàm bọc

### Ô số đúng của cột Điều chuyển không gõ được số âm trên iPhone

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Sổ ghi -12, muốn sửa thành -10 nhưng bàn phím không có dấu trừ, gõ 10 thì phần lệch thành 22
- **Nguyên nhân gốc:** inputMode decimal trên iPhone không có dấu trừ
- **Cách sửa:** cột Điều chuyển mở bàn phím chữ, có dòng nhắc ghi dấu trừ; nhận cả dấu trừ dài
- **Chặn tái phát:** ô nhận số âm không dùng inputMode decimal

### Gợi ý phiếu chuyển đưa ra phiếu đã nằm trong sổ

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Kho có trên 12 phiếu một mã: phiếu thứ 13 trở đi bị gợi là sổ chưa có, bộ phận dễ giải trình sai
- **Nguyên nhân gốc:** phép dò nhóm phiếu chỉ xét 12 phiếu đầu
- **Cách sửa:** gtNhomPhieu() xét hết phiếu, mỗi tổng giữ một cách ghép nên vẫn nhanh
- **Chặn tái phát:** cắt bớt danh sách để tính cho nhanh thì phần bị cắt không được coi là "không có"

### Dòng trả bộ phận đã giải trình lại vẫn tính là đã kết luận

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kế toán thấy 0 dòng chưa kết luận, chốt được kho với nhãn "Trả BP" cũ dù bộ phận vừa sửa
- **Nguyên nhân gốc:** chỉ xét có nhãn hay không, không so giờ giải trình với giờ kết luận; lưu kết luận cũng không cập nhật chotT trên máy
- **Cách sửa:** clChuaKL(): giải trình mới hơn lần kết luận thì phải kết luận lại; dùng ở bộ lọc, ô đếm, áp đề xuất, chốt kho; clLuuKL cập nhật chotT
- **Chặn tái phát:** xét dòng đã kết luận phải qua clChuaKL(), không so d.nhan trực tiếp; agent de_xuat.py có can_ket_luan() cùng luật

### Hộp nhắc đúng luật bị ghi thành lỗi app

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Bot cảnh báo thấy "Còn dòng ghi dở", "Chưa nạp file hàng 0đ" như lỗi app
- **Nguyên nhân gốc:** các tiêu đề mới không có trong LOI_KHONG_GHI
- **Cách sửa:** thêm 4 tiêu đề vào LOI_KHONG_GHI
- **Chặn tái phát:** hộp chặn đúng luật nghiệp vụ mới thì thêm tiêu đề vào LOI_KHONG_GHI cùng lúc

### Hộp báo lỗi vỡ khi tên hàng hoặc câu lỗi agent có dấu nhỏ hơn

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Hộp báo mất chữ hoặc hiện sai định dạng
- **Nguyên nhân gốc:** errBox nhận HTML nhưng chỗ gọi truyền thẳng tên hàng, yêu cầu của kế toán, câu lỗi của agent
- **Cách sửa:** bọc escHtml ở 7 chỗ gọi
- **Chặn tái phát:** dữ liệu từ máy chủ / agent / người gõ đưa vào errBox phải qua escHtml

### Ô tiền và số vé mất số khi gõ dấu chấm ngăn nghìn

- **Sửa:** 22/12/2026 · bản `2212-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Trích trước, đề xuất bù kiểm kê đột xuất: gõ 12.500.000 thành trống, gõ 1.250 vé thành 1,25
- **Nguyên nhân gốc:** ô type=number chỉ hiểu dấu chấm là thập phân, gõ hai dấu chấm thì trả rỗng, không báo gì
- **Cách sửa:** thêm oTien(): chỉ giữ chữ số; hiện lại số có ngăn nghìn; hộp xác nhận trích trước liệt kê cả doanh thu ngoài
- **Chặn tái phát:** ô tiền / số đếm nguyên dùng oTien(), ô số lượng dùng oSo(), không dùng type=number

### Nhận hàng từ kho tổng báo "Đã thêm" trước khi máy chủ nhận

- **Sửa:** 22/12/2026 · bản `2212-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Máy chủ từ chối thì BP thấy cả "Đã thêm nhập kho" lẫn hộp báo lỗi, số vừa gõ bị xoá; nhật ký vẫn ghi là đã nhận hàng
- **Nguyên nhân gốc:** Nút Thêm dòng gọi dbIns không chờ, báo thành công và xoá ô số ngay
- **Cách sửa:** Chờ kết quả rồi mới báo, ghi nhật ký và xoá ô; lỗi thì giữ nguyên mã và số; khoá nút khi đang lưu để bấm đúp không ghi 2 dòng
- **Chặn tái phát:** Form nhập phải await dbIns rồi mới báo và dọn màn; kiem-tuan có mẫu TÁI PHÁT

### Ô số lượng nuốt dấu phẩy, gõ 12,5 thành 125

- **Sửa:** 22/12/2026 · bản `2212-01`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Máy để ngôn ngữ tiếng Anh, gõ 12,5 ở ô đếm / xin hàng / hủy / nhập kho / bàn giao ca thì ô nhận 125 và không báo gì; ô còn nhận cả số âm
- **Nguyên nhân gốc:** Ô dùng type="number", trình duyệt bỏ dấu phẩy khi ngôn ngữ của nó dùng dấu chấm thập phân
- **Cách sửa:** Mọi ô số lượng dùng type="text" + data-so (hàm oSo), chuẩn hoá phẩy = chấm = thập phân, bỏ dấu âm và chữ
- **Chặn tái phát:** Ô số lượng mới gọi oSo(), không dùng type=number; kiem-tuan có mẫu TÁI PHÁT

### Bản tiếng Anh dịch nút lọc "Tất cả" thành "Everyone"

- **Sửa:** 22/12/2026 · bản `2212-01`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Chuyển sang EN, mọi nút lọc "Tất cả" hiện "Everyone"
- **Nguyên nhân gốc:** Từ điển TXT.en dùng một khoá chung cho nút lọc và cho người nhận thông báo
- **Cách sửa:** Đổi bản dịch của khoá "Tất cả" thành "All"
- **Chặn tái phát:** Thêm khoá vào TXT.en phải xét mọi chỗ dùng khoá đó; kiem-tuan có mẫu TÁI PHÁT

### Mở màn mới trên điện thoại rơi giữa trang

- **Sửa:** 22/12/2026 · bản `2212-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bấm mở một việc hoặc bấm quay lại trên điện thoại, màn mới hiện ở giữa trang, phải tự kéo lên mới thấy tiêu đề
- **Nguyên nhân gốc:** html và body cùng height:100% + overflow-x:hidden nên phần cuộn là body; window.scrollTo(0,0) không có tác dụng
- **Cách sửa:** Lệnh scrollTo(0,0) đặt luôn document.body.scrollTop=0; nút Về Kiểm kê cũng kéo về đầu trang
- **Chặn tái phát:** Về đầu trang phải kéo cả body, thử ở khổ điện thoại; kiem-tuan có mẫu TÁI PHÁT

### Hai máy cùng bổ sung một phiếu kiểm kê, máy mất mạng lên sau đè mất số máy kia vừa lưu

- **Sửa:** 21/12/2026 · bản `1812-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Máy A mất mạng bổ sung phiếu, máy B (có mạng) bổ sung cùng phiếu; A có mạng lại thì số và lịch sử bổ sung của B biến mất, không báo gì
- **Nguyên nhân gốc:** Mục 'sua' trong hàng đợi chỉ giữ bản items/edits đầy đủ của máy A rồi UPDATE thẳng; luồng có mạng đã có gộp (nSua + tronSuaPhieu) nhưng hàng đợi không ghi mốc nên không biết có người chen vào
- **Cách sửa:** outboxThemSua ghi mốc nGoc/goc từ nháp (giữ mốc cũ khi đã có bản chờ, kể cả bản vừa rút ra trong guiSuaPhieu). Khi gửi: đọc phiếu, số lần bổ sung khác mốc thì tronSuaPhieu (ô máy này sửa giữ số máy này, ô khác lấy số mới), nối lịch sử, báo "đã gộp, không đè". E2E: A sửa ô A, Lan sửa ô B → gửi lên A=5,B=9, lịch sử Lan+Mai; không ai chen → gửi thẳng; mốc giữ đúng qua 3 lần xếp hàng
- **Chặn tái phát:** Mọi ghi đè cả bản (items/edits) phát lại từ hàng đợi phải mang mốc phiên bản và gộp khi máy chủ đã đổi. kiem-tuan có mẫu TÁI PHÁT
- **Dấu hiệu nhận diện (bot canh):** `đã gộp, không đè`

### Tài khoản nào cũng bắn được thông báo đẩy giả tới máy cả công ty và xoá được đăng ký thông báo của người khác

- **Sửa:** 21/12/2026 · bản `1812-03`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Chưa xảy ra. Thẩm định 18/12 thấy nhân viên bất kỳ gọi /api/push-send với danh sách máy tuỳ ý + nội dung tuỳ ý thì máy chủ vẫn gửi; ps_del using(true) cho xoá sạch push_subs
- **Nguyên nhân gốc:** push-send chỉ kiểm phiên + PIN, không kiểm vai và tin nguyên danh sách máy client đưa lên (app tự đọc push_subs rồi gửi); policy xoá push_subs mở using(true) để app dọn máy chết
- **Cách sửa:** Chế độ {kho:{plant,sloc},tru}: máy chủ tự tra push_subs bằng khoá service, tự dọn máy chết. Chế độ {subs} chỉ cho bot (khoá service) hoặc admin (thông báo chung). pushToWh đổi sang chế độ kho. SQL PHẦN 64: ps_del chỉ cho kho được gán / admin-kế toán. Thử node: nhân viên gửi subs → 403 (code cũ 200), gửi theo kho → đúng máy, bỏ người thao tác, máy chết được dọn; admin, bot vẫn gửi được; E2E app gửi đúng {kho}, không đọc push_subs
- **Chặn tái phát:** Cổng /api không bao giờ tin danh sách đích client gửi lên — máy chủ tự tra theo khoá nghiệp vụ. kiem-tuan có 2 mẫu TÁI PHÁT
- **Dấu hiệu nhận diện (bot canh):** `Chỉ quản trị được gửi thông báo tới danh sách máy tự chọn`

### Từ ngày 26 màn kế toán mặc định kỳ mới trống thay vì kỳ bộ phận đang nộp kiểm kê

- **Sửa:** 18/12/2026 · bản `1712-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Ngày 26–31 kế toán mở Việc của tôi / Tiến độ / Điều hành / Up Excel / Nhập–Xuất–Tồn / File 0đ thấy kỳ sau trống trơn, phải tự chọn lại kỳ vừa đóng.
- **Nguyên nhân gốc:** kyKiemKe() trả curPeriod(); theo luật 26→25, từ ngày 26 curPeriod đã là kỳ sau trong khi bộ phận đang nộp biên bản của kỳ vừa đóng (cùng loại lỗi làm lệch 6 phiếu kỳ 10).
- **Cách sửa:** kyKiemKe(): kỳ hiện tại đã có count_lists thì lấy kỳ hiện tại; chưa có mà kỳ liền trước còn kho đã mở chưa duyệt xong thì lấy kỳ liền trước; còn lại kỳ hiện tại.
- **Chặn tái phát:** Kỳ mặc định của màn kiểm kê luôn theo kỳ kế toán đã mở sổ còn dở, không theo lịch; thử bằng ngày giả 26–31.

### Người đang làm việc bị đẩy ra màn chờ duyệt, báo "Chưa ghi được hồ sơ chờ duyệt" — ♻️ tái phát 3 lần

- **Sửa:** 18/12/2026 · bản `1812-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Nhân viên đã được duyệt đăng nhập lại thì thấy hộp "Chưa ghi được hồ sơ chờ duyệt" rồi màn "Tài khoản đang chờ quản trị gán quyền" (4 lần 15–18/12: Xuân Mai, Minh Tuấn, Hữu Vinh)
- **Nguyên nhân gốc:** Máy để trang mở lâu chạy bản cũ, cổng phiên bản máy chủ chặn đọc profiles (CAN_CAP_NHAT). _afterAuth chỉ lấy data, bỏ qua error, nên tưởng chưa có hồ sơ, ghi lại hồ sơ thành pending (cũng bị chặn) và hiện màn chờ duyệt
- **Cách sửa:** Đọc error trước: CAN_CAP_NHAT thì capNhatNgay(); lỗi mạng thì vào chế độ ngoại tuyến; lỗi khác thì báo "Chưa đọc được hồ sơ tài khoản" và về màn đăng nhập. Chỉ khi đọc thành công mà không có dòng mới tạo hồ sơ. doSignIn/doSignUp gọi kiemPhienBan() (tối đa 3 giây) trước khi gửi. E2E 3 tình huống trên dữ liệu thật đạt
- **Chặn tái phát:** Mọi lệnh đọc Supabase phải xét error trước khi dùng data — data null không có nghĩa là không có dòng. kiem-tuan có mẫu TÁI PHÁT cho đúng dòng cũ
- **Dấu hiệu nhận diện (bot canh):** `Chưa ghi được hồ sơ chờ duyệt`
- **Tái phát gần nhất:** 09:30 26/12/2026

### Kế toán duyệt chốt tồn bị báo "tài khoản này chưa được phép duyệt" dù đã duyệt xong

- **Sửa:** 18/12/2026 · bản `1812-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Vy duyệt 10 bản chốt tồn sáng 15/12, 2 lần hiện hộp "Chưa duyệt được bản chốt tồn — Số dòng đổi: 0" ngay sau một lần duyệt thành công
- **Nguyên nhân gốc:** Không phải thiếu quyền (cs_update cho admin + ketoan_vien). Bấm duyệt lại bản vừa duyệt (bấm 2 lần / màn chưa đổi trạng thái; nhánh ghi tồn đầu kỳ lỗi còn return trước khi đổi trạng thái trên máy) nên điều kiện status='Chờ duyệt' khớp 0 dòng
- **Cách sửa:** Khoá theo từng bản khi đang duyệt (_csDangDuyet); đổi trạng thái trên máy ngay khi máy chủ xác nhận; gặp 0 dòng thì đọc lại bản đó — đã duyệt thì báo "Bản này đã được duyệt rồi — <người duyệt>" và vẽ lại màn, còn chờ duyệt thì mới báo lỗi. E2E 3 tình huống đạt
- **Chặn tái phát:** Gặp UPDATE 0 dòng có điều kiện trạng thái thì phải đọc lại trạng thái thật trước khi báo lỗi; nút ghi phải khoá khi đang chờ máy chủ. kiem-tuan có mẫu TÁI PHÁT
- **Dấu hiệu nhận diện (bot canh):** `Chưa duyệt được bản chốt tồn`

### Quét ảnh vẫn có lúc trả 504 trống không lời giải thích — ♻️ tái phát 1 lần

- **Sửa:** 18/12/2026 · bản `1812-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bộ phận quét ảnh nhận lỗi 504 của Vercel thay vì câu báo "Đọc ảnh quá lâu" có chi tiết
- **Nguyên nhân gốc:** api/ocr.js bắt đầu đếm ngân sách 54 giây SAU khâu kiểm phiên (3 lượt gọi Supabase); kiểm phiên chậm thì tổng vượt 60 giây Vercel cắt hàm
- **Cách sửa:** T0 lấy từ lúc hàm bắt đầu (T_VAO). Thử với kiểm phiên chậm 10 giây + Google treo: trả 504 có chi tiết đúng 54,0 giây (trước sửa là 64 giây)
- **Chặn tái phát:** Mọi hàm /api có hạn giờ phải đếm từ đầu hàm, không từ giữa. kiem-tuan có mẫu TÁI PHÁT
- **Dấu hiệu nhận diện (bot canh):** `Đọc ảnh quá lâu`
- **Tái phát gần nhất:** 09:30 31/12/2026

### Quét ảnh vẫn báo đọc ảnh quá lâu dù chỉ gửi 1 ảnh — ♻️ tái phát 1 lần

- **Sửa:** 18/12/2026 · bản `1812-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bản 1812-01 gửi 1 ảnh 326 KB vẫn lỗi 504 "Đọc ảnh quá lâu", chi tiết gemini-3.6-flash qua 54s chưa trả lời.
- **Nguyên nhân gốc:** Khóa AI mới (dạng AQ.…) chỉ dùng được model đời 3.x; gemini-3.6-flash có lúc không trả lời trong 54s, mà máy chủ dồn cả ngân sách thời gian cho một model nên không còn đường lui.
- **Cách sửa:** Model thường chỉ được chờ tối đa 28s; quá thì thử gemini-flash-lite-latest trong thời gian còn lại. App nhớ model chạy được (gmodel) nên lần sau đi thẳng Flash-Lite. Cả hai cùng treo thì trả 504 kèm chi tiết từng model.
- **Chặn tái phát:** Không dồn toàn bộ hạn 60s của Vercel cho một model AI — luôn chừa thời gian cho một model nhẹ dự phòng.
- **Dấu hiệu nhận diện (bot canh):** `Đọc ảnh quá lâu`
- **Tái phát gần nhất:** 09:30 31/12/2026

### Quét ảnh phiếu kho tổng báo đọc ảnh quá lâu liên tục — ♻️ tái phát 1 lần

- **Sửa:** 18/12/2026 · bản `1812-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** BP quét ảnh phiếu xuất kho tổng (phiếu dài, nhiều ảnh) liên tục báo "Đọc ảnh quá lâu — thử lại với ít ảnh hơn"; sáng 18/12 có 5 lần liền.
- **Nguyên nhân gốc:** App gửi tối đa 4 ảnh trong MỘT lượt /api/ocr; gemini-3.6-flash ở mức suy nghĩ 'low' đọc quá 54s nên máy chủ tự cắt trước hạn 60s của Vercel.
- **Cách sửa:** Mỗi ảnh gửi một lượt riêng (tối đa 2 lượt song song) rồi ghép dòng; ảnh nào lỗi chỉ ảnh đó báo, kèm cảnh báo bảng đang thiếu dòng của ảnh đó. Máy chủ: Gemini 3.x dùng thinkingLevel 'minimal', model không nhận thì lùi 'low', rồi mới bỏ tham số.
- **Chặn tái phát:** Không gộp nhiều ảnh vào một lượt gọi AI có hạn 60s; mỗi lần đổi model mặc định phải đo thời gian đọc một phiếu dài.
- **Dấu hiệu nhận diện (bot canh):** `Đọc ảnh quá lâu`
- **Tái phát gần nhất:** 09:30 31/12/2026

### Nạp file chốt tồn / tồn đầu kỳ xuất từ SAP báo không nhận ra cột Số lượng

- **Sửa:** 18/12/2026 · bản `1812-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kế toán nạp file chốt tồn SAP (Material · Material Description · Base Unit of Measure · Closing Stock) thì app báo "Không đọc được file chốt tồn", mọi dòng số lượng không hợp lệ (Vy 15/12)
- **Nguyên nhân gốc:** importOpeningT6 tìm cột số lượng theo các chữ soluong/sl/ton/qty… không có "closingstock"; không thấy thì lùi về cột 1 là cột tên hàng (chữ)
- **Cách sửa:** Ưu tiên cột closingstock, thêm "stock"; không nhận tiêu đề nào thì chọn cột (khác cột mã) có nhiều ô là số nhất trong 30 dòng đầu. E2E: xlsx + xls UTF-16 SAP, mẫu tiếng Việt cũ, tiêu đề lạ, có thêm cột Stock Type đều đúng
- **Chặn tái phát:** Hàm nhận cột không được đoán cột kế bên khi không khớp tiêu đề — phải chọn theo dữ liệu hoặc báo lỗi. kiem-tuan có mẫu TÁI PHÁT
- **Dấu hiệu nhận diện (bot canh):** `Không đọc được file chốt tồn`

### Thẻ dựng Z55 thiếu dòng điều chuyển và mất cảnh báo kho nhận lệch khi bảng chênh lệch quá 1.000 dòng

- **Sửa:** 18/12/2026 · bản `1812-02`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kỳ có trên 1.000 dòng điều chuyển thì thẻ Z55 chỉ hiện 1.000 dòng; cảnh báo "Kho nhận đang lệch" mất âm thầm (chưa xảy ra, sẽ gặp khi đổ cả kỳ 12)
- **Nguyên nhân gốc:** z55Tai đọc cl_dong bằng .range(0,1999) và .range(0,4999) nhưng PostgREST vẫn chỉ trả 1.000 dòng mỗi lần; lỗi truy vấn kho nhận bị bỏ qua im lặng
- **Cách sửa:** Thêm layDuTrang(mk,khoa) đọc đủ mọi trang có lọc, sắp theo id; truy vấn kho nhận chia lô 150 mã, lỗi thì ghi "Chưa kiểm được kho nhận" lên dòng. Danh sách thiết bị (push_subs) cũng đọc đủ trang; sổ lỗi 24 giờ ghi đúng .limit(1000). E2E 1.500 dòng: đủ 1.500, cảnh báo mã thứ 1.401 đúng, lỗi kho nhận hiện rõ
- **Chặn tái phát:** Cấm .range/.limit xin quá 1.000 dòng một lần — kiem-tuan có chốt kiemXinQua1000 quét index.html, api, lib
- **Dấu hiệu nhận diện (bot canh):** `Kho nhận đang lệch`

### Tải lại app lúc mạng mạnh vẫn bị báo mất kết nối mạng và khoá 5 phút

- **Sửa:** 17/12/2026 · bản `1712-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Mạng mạnh, bấm tải lại app 2–3 lần thì app hiện màn "Mất kết nối mạng" và không vào được trong 5 phút.
- **Nguyên nhân gốc:** Rời trang / tải lại thì trình duyệt cắt các lệnh đang gửi dở và báo "Failed to fetch" giống hệt mất mạng; cầu dao (1412-27) thấy MỘT lỗi là khoá 5 phút và lưu trạng thái khoá trên máy, nên lần mở sau vào thẳng màn chờ.
- **Cách sửa:** Bỏ qua lỗi xảy ra lúc đang rời trang (pagehide/beforeunload). Lỗi lần đầu thì dò lại /auth/v1/health một lần: máy chủ trả lời thì không khoá; chỉ khoá khi dò cũng trượt hoặc trình duyệt báo offline. Nhiều lỗi cùng lúc chỉ dò một lần.
- **Chặn tái phát:** Không coi MỘT lệnh fetch lỗi là mất mạng — luôn xác nhận lại bằng một lệnh dò trước khi chặn người dùng; lỗi lúc rời trang không bao giờ được tính.
- **Dấu hiệu nhận diện (bot canh):** `Mất kết nối mạng`

### Bước 5 coi mã khớp lúc đổ là "mã SAP mới" và gán chênh lệch âm toàn bộ tồn

- **Sửa:** 15/12/2026 · bản `1512-06`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Đổ lại MB5B sau chốt số, Bulgogi kỳ 11 hiện 35 "mã SAP mới — BP không đếm" (Coca lệch -459, ống hút -8400…) dù các mã đó khớp lúc đổ; bấm Áp số SAP sẽ ghi chênh lệch sai vào bản chốt.
- **Nguyên nhân gốc:** Bản chốt (cl_chot.dong) chỉ chứa mã CÓ chênh lệch (lấy từ cl_dong). csSoSanh/csApSap duyệt cả mã trên SAP không có trong bản chốt và coi là mã mới, chênh lệch = -tồn SAP.
- **Cách sửa:** csSoSanh chỉ so mã có trong bản chốt; csApSap không thêm dòng "moi". Mã khớp lúc đổ để Bước 7 so tồn cuối SAP với kiểm kê của mọi mã.
- **Chặn tái phát:** Bản chốt là tập con các mã lệch — mọi bước so với SAP phải giới hạn trong tập đó, hoặc dùng nguồn đủ mã (file chênh lệch / biên bản) như Bước 7.
- **Dấu hiệu nhận diện (bot canh):** `Mã SAP mới — bộ phận không đếm`

### Kế toán định lượng mất quyền kết luận ở màn Xử lý lệch

- **Sửa:** 15/12/2026 · bản `1512-01`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** KT định lượng không thấy nút kết luận dòng lệch của kho mình
- **Nguyên nhân gốc:** xllLaKT so allowedPlants() (mảng object) bằng includes(chuỗi)
- **Cách sửa:** some(p=>(p.plant||p)===r.plant); kèm taiMauKy báo khi chưa tải được nét ký, kyBienBan hỏi máy chủ cột chu_ky, nút Đăng xuất trong WebView
- **Chặn tái phát:** allowedPlants() trả object — so bằng some(), không dùng includes
- **Dấu hiệu nhận diện (bot canh):** `Chưa tải được nét ký`

### Lớp chặn XSS bỏ sót template lồng nhau và object có toString

- **Sửa:** 15/12/2026 · bản `1512-01`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Không có triệu chứng thấy được — lỗ bảo mật; đối chứng bản cũ mã độc chạy 2 lần
- **Nguyên nhân gốc:** querySelectorAll không đi vào content của template con; wrapper chỉ kiểm typeof string sau khi DOM đã tự ép kiểu
- **Cách sửa:** sachCay đệ quy mọi el.content; ép String(v) MỘT lần trước khi gán ở 4 cửa
- **Chặn tái phát:** Bọc API DOM thì chuẩn hoá giá trị trước khi gọi hàm gốc, đừng kiểm sau

### Bước 5 MB5B báo lệch giả và "Áp số SAP" cộng điều chuyển 2 lần

- **Sửa:** 15/12/2026 · bản `1512-01`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Mọi mã có điều chuyển bị báo lệch với MB5B; bấm Áp số SAP thì xuất bán / chênh lệch lưu vào cl_chot sai đúng bằng lượng điều chuyển
- **Nguyên nhân gốc:** cldMap khai hai khoá dc (số r.dieu_chuyen và mảng Z55 r.dc) — JS lấy khoá sau, số điều chuyển thành null rồi bị dồn vào biến bù kh
- **Cách sửa:** Mảng Z55 phía client đổi tên dcZ55 (clKhoiTD, csTinh, clLuuKL); cột DB dc giữ nguyên
- **Chặn tái phát:** Thêm cột mới vào mapper thì grep tên viết tắt trong chính object đó trước khi đặt tên

### Vercel Cron chạy trùng lịch máy Khoa và bot PC không đẩy được thông báo về máy

- **Sửa:** 15/12/2026 · bản `1412-34`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Nhắc duyệt 17h chạy 2 lần; khi cắt cron thì điện thoại không còn nhận thông báo đẩy
- **Nguyên nhân gốc:** vercel.json còn khối crons; bot PC truyền appUrl rỗng nên bỏ qua Web Push
- **Cách sửa:** Bỏ crons (giữ header no-cache PWA); tách ký VAPID ra lib/web-push.js, bot PC bắn thẳng khi có khoá VAPID; het-han-dc thiếu CRON_SECRET trả 503; pin.js dùng bamPin; canh-bao canh lại bot_report_luc; gỡ uidTuToken, vnNorm thừa, nhánh BOT_NOI_CHAY
- **Chặn tái phát:** Việc chạy trên máy Khoa thì không để cron Vercel song song; đổi nơi chạy bot thì kiểm luôn đường đẩy thông báo

### Lưu chữ ký mẫu lần đầu đi vòng cổng PIN

- **Sửa:** 15/12/2026 · bản `1412-34`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Token chưa qua màn PIN vẫn ghi được chữ ký mẫu đầu tiên qua /api/ky
- **Nguyên nhân gốc:** Nhánh luu_mau chỉ hỏi PIN khi đã có mẫu cũ; khoá service bỏ qua RLS pin_cong
- **Cách sửa:** Nhánh chưa có mẫu bắt buộc phienMoPin(req)
- **Chặn tái phát:** Mọi nhánh ghi bằng khoá service phải qua tkHoatDong + phienMoPin (hoặc kiểm PIN)

### Lỗi bị nuốt im lặng hoặc chỉ báo bằng toast / Console — người dùng không biết thao tác chưa xong — ♻️ tái phát 2 lần

- **Sửa:** 14/12/2026 · bản `1412-26`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Lỗi JS bất ngờ chỉ ghi ngầm về máy chủ; nhiều chỗ báo lỗi bằng toast vài giây hoặc bảo "xem Console / F12"; ghi hồ sơ đăng ký, tắt thông báo cũ, lưu MB5B, trả lại quyền kho khi xoá người dùng nuốt lỗi (chỗ cuối còn báo "đã trả lại quyền" mà không kiểm); học tên mã vào danh mục lỗi thì chỉ in Console
- **Nguyên nhân gốc:** catch rỗng quanh lệnh ghi Supabase, kết quả { error } không đọc, báo lỗi bằng toast thay vì hộp ở lại màn
- **Cách sửa:** baoLoiJS() hiện hộp "App gặp lỗi" cho lỗi JS / promise (mỗi lỗi một lần mỗi phiên, bỏ lỗi mạng và lỗi vô hại của trình duyệt); 11 chỗ toast lỗi đổi sang errBox kèm chi tiết để sao chép; các lệnh ghi trên kiểm { error } / số dòng và nói đúng phần nào chưa lên máy chủ; câu "đã trả lại quyền kho" chỉ hiện khi trả thật
- **Chặn tái phát:** Không catch rỗng quanh lệnh ghi máy chủ; lỗi thao tác người dùng phải là hộp ở lại màn (errBox), không dùng toast; không bảo bộ phận "xem Console / F12"
- **Dấu hiệu nhận diện (bot canh):** `App gặp lỗi`
- **Tái phát gần nhất:** 09:30 29/12/2026

### Ký biên bản / phiếu báo "đã ký" trong khi thực tế chưa ký hết — ♻️ tái phát 1 lần

- **Sửa:** 14/12/2026 · bản `1412-25`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Kế toán ký nhiều biên bản một lúc thấy "Đã ký N biên bản" dù máy chủ chỉ ký được một phần; lập phiếu hàng dư / hủy mà chưa ký chỉ có toast vài giây rồi tắt; máy chủ tạm tắt ký số thì app bỏ qua im lặng
- **Nguyên nhân gốc:** ky_kk trả ok kèm danh sách bỏ qua (boQua) nhưng app đếm theo số biên bản đã chọn; báo chưa ký ở lúc lập phiếu chỉ là toast; nhánh chua_bat trả 'tat' không báo gì
- **Cách sửa:** xongKK đếm đúng số đã ký, biên bản nào chưa ký thì hộp báo liệt kê mã; baoChuaKy() dùng hộp báo ở lại màn (đang có hộp lỗi thì nối thêm dòng); baoKyTat() báo một lần khi ký số tạm tắt; phiếu ĐC chỉ coi là đã ký khi chữ ký trả về có đúng ô vừa ký
- **Chặn tái phát:** Kết quả ký / lưu hàng loạt phải đếm theo phần máy chủ xác nhận, không theo số đã gửi; báo "chưa xong" phải là hộp ở lại màn, không dùng toast
- **Dấu hiệu nhận diện (bot canh):** `chữ ký chưa được ghi vào phiếu`
- **Tái phát gần nhất:** 09:30 19/12/2026

### Bot kiểm tra tuần tự bắn báo động "nghi có người dò / tấn công app"

- **Sửa:** 14/12/2026 · bản `1412-34`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** 21:47 14/12 Telegram báo S1 dò cổng /api/ocr không có token, IP máy chủ Microsoft, chương trình node — là lệnh thử của kiem-tuan.mjs
- **Nguyên nhân gốc:** kiem-tuan cố ý gọi /api/ocr không phiên và chờ 401; từ 1412-33 lệnh như vậy bị coi là dò (trả kết quả ảo 200 + báo Telegram). Chốt tái phát cũ còn tìm phienHopLe đã được thay bằng phienMoPin
- **Cách sửa:** bỏ lệnh POST thật, kiểm tĩnh các cổng có phienMoPin / tkHoatDong / traAo / moPin / dungCron; chốt tái phát đổi sang phienMoPin(req)
- **Chặn tái phát:** Dựng bẫy / rào mới thì grep mọi script kiểm, bot, agent của chính mình xem có gọi đúng đường bị chặn không. Script kiểm không bắn lệnh giả lên máy chủ thật
- **Dấu hiệu nhận diện (bot canh):** `KIEM-TRA-TUAN`

### Tài khoản lạ tự đăng ký vẫn đặt được PIN và gọi cổng /api

- **Sửa:** 14/12/2026 · bản `1412-32`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** máy chủ cho tự đăng ký không cần xác nhận email; tài khoản chờ duyệt đặt được PIN lần đầu, mở khoá phiên rồi gọi /api/push-send bắn thông báo giả tới điện thoại nhân viên, gọi /api/ocr, /api/ky
- **Nguyên nhân gốc:** cổng /api chỉ kiểm phiên đăng nhập (và PIN), không kiểm tài khoản đã được duyệt chưa
- **Cách sửa:** lib/xac-thuc tkHoatDong (profiles.status='active' và có vai); phienMoPin đòi thêm tài khoản hoạt động; /api/pin trả chua_duyet, /api/ky trả khong_hoat_dong cho tài khoản chưa duyệt / bị khoá. App gặp chua_duyet ở bước PIN thì đăng xuất
- **Chặn tái phát:** mọi cổng /api nhận phiên người dùng phải kiểm cả 3: phiên thật, đã mở PIN, tài khoản đang hoạt động
- **Dấu hiệu nhận diện (bot canh):** `chua_duyet`

### Dữ liệu người dùng gõ được in thẳng ra HTML — chèn được mã độc (XSS)

- **Sửa:** 14/12/2026 · bản `1412-31`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** 50 chỗ in tên / ghi chú / lý do / tên đề xuất bằng innerHTML không thoát ký tự. Người lạ tự đăng ký (không cần xác nhận email) đặt tên <img src=x onerror=…> là mã chạy trên máy admin khi mở danh sách duyệt — đọc được phiên, bắt phím PIN
- **Nguyên nhân gốc:** không có lớp lọc chung; mỗi chỗ tự nhớ escHtml và nhiều chỗ quên. Cổng /api dùng khoá service role nên đi vòng qua cổng PIN của RLS
- **Cách sửa:** lớp chặn ở đầu trang bọc innerHTML / outerHTML / insertAdjacentHTML / createContextualFragment / document.write — gỡ mọi thuộc tính on…, link javascript:/vbscript:/data:text/html, srcdoc, thẻ script/iframe/object/embed/base/meta/link/form (chỉ giữ onclick="exportCounts()/exportTransfers()"); PDF ghi iframe qua locHtml. lib/xac-thuc phienMoPin: /api/ocr, /api/push-send, /api/set-password, /api/mo-ky-kiem-ke (phiên admin) phải là phiên đã mở PIN; /api/het-han-dc chỉ còn CRON_SECRET
- **Chặn tái phát:** Không viết on…="" trong chuỗi HTML (sẽ bị gỡ) — gắn sự kiện bằng .onclick/addEventListener. Cổng /api mới nhận phiên người dùng phải dùng phienMoPin
- **Dấu hiệu nhận diện (bot canh):** `onerror=`

### Mã PIN vẫn có đường gửi nguyên văn lên máy chủ

- **Sửa:** 14/12/2026 · bản `1412-30`
- **Mức:** 🔴 KHẨN
- **Triệu chứng:** Khoa thấy PIN vẫn xem được — app lỗi mã hoá thì lặng lẽ gửi {pin:"061220"} thô, máy chủ vẫn nhận; gói mã hoá chép sang phiên khác vẫn dùng được trong 2 phút
- **Nguyên nhân gốc:** maPin có đường lùi trả {pin} khi thiếu WebCrypto / chưa lấy được khoá công khai; lib/pin-ma.js nhận b.pin thô "cho app cũ"; gói không gắn với phiên
- **Cách sửa:** app không mã hoá được thì DỪNG + hộp báo (0 lượt gửi); máy chủ từ chối pin thô (pin_ma_bat_buoc); gói mang 24 ký tự cuối token phiên, khác phiên -> pin_ma_sai. Nhánh "máy chủ PIN chưa cấu hình -> dùng PIN trên máy" (đã bỏ từ 16/11) cũng bịt: giờ chặn, không cho vào
- **Chặn tái phát:** Không bao giờ có đường lùi gửi bí mật dạng thô; nhánh lỗi của bảo mật luôn là từ chối. Bản mới thay chức năng cũ thì gỡ hẳn code cũ trong cùng lần sửa
- **Dấu hiệu nhận diện (bot canh):** `pin_ma_bat_buoc`

### Màn PIN bị mở lại khi đang nhập (số PIN đang gõ tự xoá)

- **Sửa:** 14/12/2026 · bản `1412-29`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Đang gõ mã PIN thì số tự xoá; nhật ký ghi "Màn PIN bị mở lại khi đang nhập" (26/11, bản 2611-11, stack doSignIn → afterAuth → pinQua → pinUI)
- **Nguyên nhân gốc:** Bản cũ còn phiên thì initAuth tự gọi afterAuth (không bật cờ _liDang); người dùng bấm Đăng nhập cùng lúc → 2 lượt afterAuth chồng nhau, lượt sau mở lại màn PIN
- **Cách sửa:** Gốc đã bỏ ở 2611-16 (còn phiên phải bấm Đăng nhập). Thêm chốt: afterAuth() bọc _afterAuth() — đang chạy thì lượt gọi sau dùng chung promise, không chạy lượt thứ hai
- **Chặn tái phát:** Luồng đăng nhập / mở khoá chỉ được có một lượt chạy; hàm có màn chờ người dùng nhập phải chống gọi chồng ở chính hàm đó, không chỉ ở nút bấm
- **Dấu hiệu nhận diện (bot canh):** `Màn PIN bị mở lại khi đang nhập`

### Câu báo mạng làm bộ phận hiểu lầm "có mạng app tự đẩy số lên"

- **Sửa:** 14/12/2026 · bản `1412-28`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Bộ phận đọc "có mạng lại app tự gửi" rồi đóng app / không bấm Gửi nháp, tưởng số đã lên hệ thống
- **Nguyên nhân gốc:** Câu chữ (MANG_T3, MANG_D3, hộp hàng đợi, chế độ ngoại tuyến, thẻ phiếu chờ gửi, màn chờ cầu dao) nói "app tự gửi" trong khi app chỉ gửi hàng đợi lúc đang mở, còn nháp đếm dở không bao giờ tự gửi
- **Cách sửa:** Mọi câu đổi thành "có mạng thì MỞ APP LÊN và để app mở một lát — app chỉ gửi lúc đang mở"; màn chờ cầu dao tách 2 dòng: phiếu đã bấm Gửi (để app mở là gửi) và kho đếm dở (CHƯA gửi — vào lại Kiểm kê bấm Hoàn thành & Gửi); bản tiếng Anh sửa theo
- **Chặn tái phát:** Câu báo không hứa việc app không làm được khi đóng; phân biệt rõ hàng đợi (đã bấm Gửi) với nháp (chưa gửi)
- **Dấu hiệu nhận diện (bot canh):** `app tự gửi`

### Màn đăng nhập giật trên PC

- **Sửa:** 14/12/2026 · bản `1412-22`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Màn đăng nhập / chọn hình thức đăng nhập chạy giật, nhập email mật khẩu bị khựng
- **Nguyên nhân gốc:** .login-card2 có backdrop-filter blur(20px) saturate(140%) nằm trên nền có sao + sao băng chạy liên tục → mỗi khung hình trình duyệt phải làm mờ lại cả khung 402×516; .inv-aura thêm filter blur(14px) trên lớp có hoạt ảnh
- **Cách sửa:** Bỏ backdrop-filter (nền khung nâng lên gần đặc .93/.96 nên nhìn như cũ, thêm contain:paint); bỏ filter blur của .inv-aura, giữ quầng sáng bằng radial-gradient mềm hơn
- **Chặn tái phát:** Không dùng backdrop-filter / filter blur trên phần tử nằm trên hoặc chứa nền đang chuyển động; hiệu ứng màn đăng nhập chỉ dùng transform + opacity

### Mã PIN lộ nguyên văn trong DevTools (Network → Payload)

- **Sửa:** 14/12/2026 · bản `1412-21`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Mở DevTools khi đăng nhập / ký phiếu, request /api/pin và /api/ky hiện payload {pin:"061220"} đọc được ngay
- **Nguyên nhân gốc:** App gửi PIN thô trong thân JSON; HTTPS chỉ che đường truyền, không che với người ngồi trước máy hay tiện ích trình duyệt đọc request
- **Cách sửa:** lib/pin-ma.js — app lấy khoá công khai máy chủ (GET /api/pin), ECDH P-256 dùng một lần + AES-GCM mã hoá {pin,t}, gửi {pe:{k,iv,c}}; máy chủ (khoá riêng suy từ PIN_PEPPER/service key) giải ra rồi kiểm như cũ; gói quá 2 phút hoặc bị sửa thì từ chối. Áp cho /api/pin (kiem, dat) và /api/ky (ký, chốt, vẽ lại chữ ký)
- **Chặn tái phát:** Không gửi PIN / mật mã thô trong thân request — luôn qua maPin(); cổng mới nhận PIN phải gọi moPin(b) ở máy chủ
- **Dấu hiệu nhận diện (bot canh):** `pin_ma_sai`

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

### Tải PDF biên bản / phiếu thì chữ ký bị mất, chỉ còn một nét nhỏ

- **Sửa:** 26/11/2026 · bản `2611-15`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Ô Đại diện kế toán / Đại diện kiểm kê trong file PDF chỉ hiện một mẩu nét (dấu <, một gạch), tên và mã băm vẫn có
- **Nguyên nhân gốc:** Chữ ký là SVG viewBox 600x220 thu nhỏ bằng CSS; html2canvas không áp viewBox nên vẽ ở kích thước gốc rồi cắt theo ô ký, chỉ còn góc trên bên trái
- **Cách sửa:** Trước khi chụp, tự vẽ từng chữ ký (Path2D) thành ảnh PNG đúng kích thước ô ký, thay vào chỗ SVG
- **Chặn tái phát:** Nội dung đưa vào html2canvas không dùng SVG có viewBox — đổi sang ảnh raster đúng kích thước trước khi chụp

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

### Màn đăng nhập giật, vào app chậm

- **Sửa:** 26/11/2026 · bản `2611-08`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** Màn đăng nhập trên máy văn phòng giật, rê chuột càng giật; bấm đăng nhập xong phải chờ lâu mới vào app
- **Nguyên nhân gốc:** Chế độ nhẹ chỉ bật khi đo thấy máy yếu (mấy giây đầu vẫn chạy đủ ~44 hiệu ứng toàn màn); ảnh nền vừa phóng to vừa lọc màu mỗi khung hình; nền nghiêng theo chuột vẽ lại 6 lớp toàn màn; bản 2611-04 thêm một lượt hỏi chữ ký mẫu TRƯỚC khi vào app
- **Cách sửa:** Bật login-nhe cho mọi máy, bỏ filter ảnh nền, bỏ nghiêng theo chuột; batBuocChuKy chạy sau enterApp (hộp vẽ phủ kín màn, vẫn bắt buộc)
- **Chặn tái phát:** Màn đăng nhập không dùng lớp phủ toàn màn chạy liên tục, filter hay hiệu ứng theo chuột; mọi kiểm tra thêm khi vào app chạy sau enterApp, không chặn trước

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

### Bot cảnh báo nhiễu vì sổ lỗi ghi cả thông báo chặn nghiệp vụ

- **Sửa:** 26/11/2026 · bản `2611-02`
- **Mức:** 🟡 NHẸ
- **Triệu chứng:** danh sách lỗi người dùng đầy "Phiếu đã quá hạn duyệt 48 giờ", "Kho đang kiểm kê", "Dữ liệu chưa được đưa lên… do mạng", "Script error." — không phải lỗi app
- **Nguyên nhân gốc:** ghiLoiApp ghi MỌI errBox và mọi window.onerror, kể cả hộp chặn đúng luật và lỗi script khác nguồn (trình duyệt giấu chi tiết)
- **Cách sửa:** LOI_KHONG_GHI bỏ 5 tiêu đề chặn nghiệp vụ / báo mất mạng; bỏ "Script error." không chi tiết
- **Chặn tái phát:** hộp báo chặn đúng luật thêm tiêu đề vào LOI_KHONG_GHI; sổ lỗi chỉ dành cho lỗi thật

### Cổng gửi thông báo nhận địa chỉ bất kỳ + vài chỗ dễ thiếu dữ liệu

- **Sửa:** 26/11/2026 · bản `2611-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** agent rà soát báo push-send không kiểm endpoint, opening_stock đọc không phân trang, model Claude sai tên, nhập kho SAP cập nhật từng dòng dễ quá 60 giây
- **Nguyên nhân gốc:** push-send gọi fetch tới mọi URL client gửi lên; opening_stock dùng select('*') một lần (cắt ở 1.000 dòng); claude-sonnet-5 không tồn tại; vòng for await tuần tự
- **Cách sửa:** push-send chỉ gửi tới máy chủ Web Push chuẩn (https, FCM/WNS/Apple/Mozilla, không cổng lạ); opening_stock qua fetchAllRows; model claude-sonnet-5-5; nhap-kho-sap chayGioi 8 lệnh song song; vercel.json thêm nosniff, X-Frame-Options SAMEORIGIN, Referrer-Policy
- **Chặn tái phát:** cổng /api gọi ra ngoài theo địa chỉ client gửi phải có danh sách cho phép; mọi bảng có thể vượt 1.000 dòng đọc qua fetchAllRows; vòng ghi Supabase trong hàm Vercel chạy song song có giới hạn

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

### Quét ảnh lỗi 504 vì quá giờ — ♻️ tái phát 3 lần

- **Sửa:** 20/10/2026 · bản `2010-01`
- **Mức:** 🟠 NẶNG
- **Triệu chứng:** Quét phiếu dài trả 504, không có lý do.
- **Nguyên nhân gốc:** Gemini 2.5/3.x mặc định "suy nghĩ" trước khi trả lời → vượt 60 giây của Vercel.
- **Cách sửa:** Hạ mức suy nghĩ theo model; mỗi lượt gọi có hạn giờ, tự trả 504 kèm lý do trước mốc 54 giây.
- **Chặn tái phát:** Giữ thinkCfg và giới hạn giờ trong api/ocr.js; phiếu dài thì chụp từng tờ.
- **Dấu hiệu nhận diện (bot canh):** `Đọc ảnh quá lâu`
- **Tái phát gần nhất:** 09:30 31/12/2026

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
| SC-0101-01 | 🟠 NẶNG | Nhiều người cùng gặp một lỗi (chi tiết trong app) | 09:30 01/01/2027 |  | **Đang mở** |
| SC-3112-04 | 🟠 NẶNG | Tái phát: Quét ảnh phiếu kho tổng báo đọc ảnh quá lâu liên tục | 09:30 31/12/2026 | 09:30 01/01/2027 | Đã ổn lại |
| SC-3112-01 | 🟠 NẶNG | Tái phát: Quét ảnh lỗi 504 vì quá giờ | 09:30 31/12/2026 | 09:30 01/01/2027 | Đã ổn lại |
| SC-3112-02 | 🟠 NẶNG | Tái phát: Quét ảnh vẫn có lúc trả 504 trống không lời giải thích | 09:30 31/12/2026 | 09:30 01/01/2027 | Đã ổn lại |
| SC-3112-03 | 🟠 NẶNG | Tái phát: Quét ảnh vẫn báo đọc ảnh quá lâu dù chỉ gửi 1 ảnh | 09:30 31/12/2026 | 09:30 01/01/2027 | Đã ổn lại |
| SC-2912-01 | 🟠 NẶNG | Tái phát: Lỗi bị nuốt im lặng hoặc chỉ báo bằng toast / Console — người dùng không biết thao tác chưa xong | 09:30 29/12/2026 | 09:30 30/12/2026 | Đã ổn lại |
| SC-2612-01 | 🟠 NẶNG | Tái phát: Người đang làm việc bị đẩy ra màn chờ duyệt, báo "Chưa ghi được hồ sơ chờ duyệt" | 09:30 26/12/2026 | 09:30 27/12/2026 | Đã ổn lại |
| SC-1912-01 | 🟠 NẶNG | Agent nhập kho SAP chưa đẩy số ngày 18/12/2026 | 09:30 19/12/2026 | 09:30 21/12/2026 | Đã ổn lại |
| SC-1912-02 | 🟠 NẶNG | Tái phát: Ký biên bản / phiếu báo "đã ký" trong khi thực tế chưa ký hết | 09:30 19/12/2026 | 09:30 23/12/2026 | Đã ổn lại |
| SC-1812-01 | 🟠 NẶNG | Hàm máy chủ /api/ocr lỗi liên tục | 09:30 18/12/2026 | 09:30 19/12/2026 | Đã ổn lại |
| SC-1612-01 | 🟠 NẶNG | Bot tự huỷ phiếu điều chuyển quá hạn (máy anh 8h30) không chạy | 09:30 16/12/2026 | 09:30 18/12/2026 | Đã ổn lại |
