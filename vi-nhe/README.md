# Ví Nhẹ

Trợ lý chi tiêu cá nhân bằng tiếng Việt: ghi nhanh, biết phần tiền còn có thể chi, giữ tiền hóa đơn và xem ngân sách. Project độc lập, không dependency, không API key, không bước build.

## Chạy

Cần Node.js 22 trở lên. Trong thư mục này:

```powershell
npm start
```

Mở **http://127.0.0.1:4173**. Hoặc bấm `start.cmd` trên Windows. Giữ cửa sổ terminal khi sử dụng; Ctrl+C để dừng. Đổi cổng bằng `$env:PORT=4174` trước khi chạy nếu cần. Dùng cùng địa chỉ/cổng để truy cập lại dữ liệu cũ. Không mở trực tiếp index.html bằng file:// vì app dùng JavaScript modules.

## Bắt đầu

App mở sổ mẫu có nhãn. Bấm **Bắt đầu sổ của tôi**, xác nhận rồi nhập đầu kỳ, khoản giữ tiết kiệm và hạn mức ở Ngân sách. Thêm hóa đơn ở mục Hóa đơn. Tại Tổng quan, thử `cà phê 35k`, `đổ xăng 70k`, `siêu thị 250.000đ`, `lương 15tr`; app mở form để xem lại trước khi lưu. Bộ nhập nhanh dùng quy tắc, không gọi AI. Danh mục gợi ý có thể sửa.

Giao dịch hỗ trợ thêm/sửa/xóa, tìm kiếm, lọc loại và chuyển tháng. Hóa đơn hàng tháng chỉ ghi vào sổ khi xác nhận đã trả. Thử khoản mua ở Tổng quan chỉ là mô phỏng. Xuất CSV theo tháng hoặc JSON toàn bộ sổ ở Dữ liệu & cài đặt. Khôi phục JSON sẽ có bước xác nhận trước khi thay thế sổ.

## Dữ liệu và giới hạn

- Dữ liệu lưu localStorage, không mã hóa, không đồng bộ; dọn dữ liệu trình duyệt sẽ làm mất sổ. Sao lưu JSON định kỳ. Các thao tác đổi sổ có xác nhận, không tự sao lưu.
- Số dư và khả dụng dựa hoàn toàn vào sổ tự nhập, không kết nối ngân hàng. Khoản giữ tiết kiệm không thể hiện tiền thực đã chuyển.
- Đầu kỳ lưu theo tháng, không tự chuyển số dư tháng trước. Hạn mức danh mục dùng chung; mẫu hóa đơn áp dụng từ tháng tạo. Xóa mẫu sẽ bỏ khỏi mọi tháng, giữ lại các giao dịch đã trả.
- Chỉ hỗ trợ VND và một sổ. Các giao dịch tương lai trong backup không được tính trước ngày phát sinh. Nhập từ UI chỉ cho phép đến hôm nay.
- App chạy localhost và dùng tài nguyên có sẵn trong project. Chưa có service worker/PWA hoặc đồng bộ cloud.

## Cấu trúc

- `core.js`: mô hình, phân tích tiền nhập nhanh, kiểm tra backup và tính toán thuần.
- `app.js`: điều hướng, biểu đồ, forms, storage, backup và CSV.
- `styles.css`: giao diện responsive; `server.mjs`: HTTP server chỉ phục vụ tài nguyên app trên loopback.
- `PLAN.md`: nguồn nghiên cứu, quyết định sản phẩm và roadmap.
- `tests/core.test.mjs`: kiểm tra nghiệp vụ bằng Node test runner.

```powershell
npm test
npm run check
```
