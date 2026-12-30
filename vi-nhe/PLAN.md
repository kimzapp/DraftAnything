# Ví Nhẹ — kế hoạch sản phẩm

Ngày nghiên cứu: 10/12/2026. Phạm vi: project độc lập chạy tại máy, giao diện tiếng Việt, VND, không cần tài khoản hoặc API trả phí.

## Ý tưởng từ nghiên cứu

- [Actual Budget](https://actualbudget.org/): local-first, ngân sách theo phong bì. Áp dụng quyền sở hữu dữ liệu và hạn mức theo nhóm. Không tái sử dụng mã của sản phẩm.
- [PocketGuard Leftover](https://pocketguard.com/help/leftover/): tiền còn lại sau các khoản phải trả và kế hoạch. Cải thiện bằng công thức minh bạch và thử một khoản mua trước khi ghi sổ.
- [PocketGuard Bills](https://pocketguard.com/help/bills/): giữ tiền cho hóa đơn. Áp dụng mẫu hóa đơn hàng tháng, chỉ trừ vào sổ khi người dùng xác nhận đã trả.
- [YNAB Scheduled Transactions](https://support.ynab.com/scheduled-transactions-a-guide-BygrAIFA9): khoản định kỳ và ngày đến hạn. Áp dụng ngày cuối tháng cho tháng ngắn.
- [Saveliny](https://apps.apple.com/us/app/saveliny-ai-expense-tracker/id6824882737): giảm thao tác nhập chi tiêu. MVP dùng quy tắc tiếng Việt, không giả lập AI.

## Lựa chọn

Một trợ lý quyết định chi tiêu hằng ngày, thay vì chỉ ghi sổ: mở app → xem tiền khả dụng/ngày → nhập khoản chi → kiểm tra hạn mức. Giao diện responsive, màu xanh lá đậm, nhiều khoảng trắng, đồ thị bằng CSS/SVG, không phụ thuộc CDN.

## Bản thực hiện

1. Lõi tính toán thuần: số nguyên VND, ngày địa phương, tổng theo tháng, tiền giữ cho hóa đơn chưa trả, dự phòng tiết kiệm, nhịp chi theo ngày.
2. Tổng quan: số dư, khả dụng, cơ cấu chi, nhịp chi 7 ngày, nhận xét dựa trên dữ liệu, thử khoản mua.
3. Giao dịch: nhập nhanh có xem lại, thêm/sửa/xóa, tìm kiếm và lọc, thu/chi, ngày, danh mục.
4. Kế hoạch: hạn mức nhóm; số dư đầu kỳ và khoản giữ tiết kiệm riêng mỗi tháng; hóa đơn tháng với đánh dấu đã trả không trùng lặp.
5. Dữ liệu: mẫu tùy chọn có nhãn rõ, bắt đầu sổ thật, localStorage có xử lý lỗi, JSON backup/restore kiểm tra cấu trúc, CSV xuất sổ.
6. Kiểm tra: unit test công thức, parsing, ngày ngắn, dữ liệu nhập, chu kỳ hóa đơn; smoke HTTP và kiểm tra giao diện nếu trình duyệt có thể truy cập.

## Quy tắc tính

- Số dư ghi sổ = đầu kỳ + thu đã ghi đến ngày xem − chi đã ghi đến ngày xem.
- Khả dụng = số dư − hóa đơn tháng chưa trả − khoản giữ tiết kiệm. Đây là mức gợi ý theo dữ liệu tự nhập, không phải số dư ngân hàng.
- Hạn mức danh mục là cảnh báo, không trừ lần nữa khỏi khả dụng (tránh tính hai lần).
- Tháng hiện tại: chỉ tính giao dịch đến hôm nay, chia số ngày còn lại bao gồm hôm nay. Tháng quá khứ: tính cả tháng, không hiển thị mức/ngày. Tháng tương lai: dùng đầu kỳ và hóa đơn để xem kế hoạch, không ghi trước thu nhập vào khả dụng.
- Đầu kỳ từng tháng do người dùng nhập, không tự chuyển số dư để tránh suy luận từ sổ chưa đầy đủ. Hóa đơn áp dụng từ tháng tạo, giữ tiền cả khi quá hạn. Thanh toán tạo giao dịch gắn mã hóa đơn; xóa giao dịch sẽ mở lại hóa đơn.
- Dữ liệu trong trình duyệt chưa mã hóa; đồng bộ giữa máy là tùy chọn (từ bản 1.1, xem README). Sao lưu JSON để di chuyển. Không lưu thông tin ngân hàng.

## Phát triển tiếp

P1: CSV import có màn hình mapping và phát hiện trùng, IndexedDB + migration, PWA/offline có version cache.

P2: nhiều ví và chuyển tiền nội bộ, chu kỳ lương tùy chỉnh, mục tiêu tiết kiệm có lịch sử nạp thực tế, rollover ngân sách rõ ràng.

P3: OCR hóa đơn có xác nhận, connector ngân hàng chỉ khi có API/ủy quyền phù hợp. Không phụ thuộc các tính năng này để MVP hoạt động.

## Trạng thái bàn giao

Đã hoàn thành các bước 1–5 và kiểm tra tự động ở bước 6. `npm test`: 10/10 đạt, gồm 9 kiểm thử nghiệp vụ và một kiểm thử controller dùng DOM/storage doubles cho điều hướng, nhập nhanh, lưu, lọc, mô phỏng, xóa, sổ mới và lỗi quota. `npm run check` đạt. HTTP GET `/` trả 200 và `/app.js` có MIME JavaScript đúng.

Chưa xác minh trực quan trên desktop/mobile: browser access host không khả dụng trong phiên làm việc. Các kiểm thử controller không thay thế browser end-to-end hoặc kiểm tra layout. Roadmap P1–P3 là hướng mở rộng, chưa triển khai.

Bản 1.1 (30/12/2026): thêm đồng bộ tùy chọn có mã hóa qua Cloudflare Workers và D1.

Bản 1.2 (30/12/2026): thêm tài khoản tùy chọn (tên đăng nhập + mật khẩu) để lấy lại mã đồng bộ; vẫn mã hóa đầu cuối.

Bản 1.3 (30/12/2026): thêm API ghi giao dịch bằng khóa riêng, qua hộp chờ đã mã hóa.
