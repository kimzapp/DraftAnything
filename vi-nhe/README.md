# Ví Nhẹ

Trợ lý chi tiêu cá nhân bằng tiếng Việt: ghi nhanh, biết phần tiền còn có thể chi, giữ tiền hóa đơn và xem ngân sách. Project độc lập, không dependency, không API key, không bước build. Có thể đưa lên Cloudflare (gói miễn phí) để dùng và đồng bộ trên nhiều thiết bị.

## Chạy

Cần Node.js 22.13 trở lên. Trong thư mục này:

```powershell
npm start
```

Mở **http://127.0.0.1:4173**. Hoặc bấm `start.cmd` trên Windows. Giữ cửa sổ terminal khi sử dụng; Ctrl+C để dừng. Đổi cổng bằng `$env:PORT=4174` trước khi chạy nếu cần. Dùng cùng địa chỉ/cổng để truy cập lại dữ liệu cũ. Không mở trực tiếp index.html bằng file:// vì app dùng JavaScript modules.

`npm start` không có máy chủ đồng bộ nên không đăng nhập được. Để thử cả tài khoản và đồng bộ trên máy, chạy `npm run dev` (Wrangler, D1 cục bộ).

## Đưa lên Cloudflare

Bản đang chạy: **https://vi-nhe.vi-nhe.workers.dev**. Mỗi lần cập nhật app (lần đầu trên máy mới cần `npx wrangler login`):

```powershell
npm run deploy
```

Lệnh này cập nhật bảng D1 rồi deploy. Thêm file mới cho giao diện thì phải thêm vào cả `.assetsignore` và `server.mjs`, nếu không sẽ bị 404.

Muốn dùng tài khoản Cloudflare khác: chạy `npx wrangler d1 create vi-nhe`, chọn **No** nếu được hỏi có tự thêm cấu hình không, rồi thay `database_id` trong `wrangler.jsonc`.

## Tài khoản và đồng bộ

1. Trên máy đang có sổ: **Dữ liệu & cài đặt → Tạo tài khoản**, chọn tên đăng nhập và mật khẩu (ít nhất 10 ký tự), rồi cất mã đồng bộ hiện ra ở nơi an toàn.
2. Trên máy khác: mở cùng địa chỉ, bấm **Đăng nhập**.

- Không bắt buộc có tài khoản: có thể chọn **Bật đồng bộ không cần tài khoản** và nhập mã đồng bộ trên máy khác.
- Quên mật khẩu: nếu còn máy đang đăng nhập, bấm **Đổi tên hoặc mật khẩu** trên máy đó. Nếu không, nhập mã đồng bộ để kết nối rồi đặt mật khẩu mới. Mất cả hai thì không thể khôi phục, kể cả người quản trị máy chủ.
- **Đăng xuất** đồng bộ lần cuối rồi xóa sổ khỏi máy đó. Chưa đồng bộ được thì app không đăng xuất, để không mất dữ liệu.
- Đổi mật khẩu không đăng xuất các thiết bị khác, vì chúng dùng mã đồng bộ. Nếu mất máy, xem cách xử lý khi lộ mã bên dưới.
- Mật khẩu không rời khỏi trình duyệt. Từ mật khẩu, app suy ra (PBKDF2-SHA256, 600.000 vòng) một token để đăng nhập và một khóa để mã hóa mã đồng bộ. Mật khẩu dễ đoán vẫn là điểm yếu nếu database bị lộ.
- Mỗi địa chỉ IP được thử đăng nhập khoảng 10 lần mỗi phút.

- App đồng bộ khi mở, khi lưu, khi quay lại tab, khi có mạng lại và mỗi 60 giây lúc đang mở. Mất mạng khi đang mở app thì vẫn ghi được, có mạng sẽ gộp. App chưa mở được khi không có mạng.
- Hai máy sửa hai khoản khác nhau: giữ cả hai. Cùng sửa một khoản: bản đồng bộ sau thắng. Một bên sửa, một bên xóa: giữ bản sửa. Cùng ghi đã trả một hóa đơn: giữ cả hai giao dịch, cần xóa bớt một.
- Sổ được nén và mã hóa AES-GCM trong trình duyệt bằng khóa suy ra từ mã. D1 chỉ lưu bản mã hóa và thời điểm cập nhật.
- Ai có mã đều đọc và sửa được sổ. Không có cách lấy lại mã nếu mất nó trên mọi thiết bị và không có tài khoản. Nếu lộ mã: chọn **Xóa bản trên cloud** (tài khoản cũng bị xóa), rồi tạo lại để nhận mã mới.
- Máy chủ nhận tối đa `MAX_VAULTS` sổ (mặc định 5), mỗi sổ khoảng 1,9 MB sau khi nén và mã hóa.

## Bắt đầu

App mở sổ mẫu có nhãn. Bấm **Bắt đầu sổ của tôi**, xác nhận rồi nhập đầu kỳ, khoản giữ tiết kiệm và hạn mức ở Ngân sách. Thêm hóa đơn ở mục Hóa đơn. Tại Tổng quan, thử `cà phê 35k`, `đổ xăng 70k`, `siêu thị 250.000đ`, `lương 15tr`; app mở form để xem lại trước khi lưu. Bộ nhập nhanh dùng quy tắc, không gọi AI. Danh mục gợi ý có thể sửa.

Giao dịch hỗ trợ thêm/sửa/xóa, tìm kiếm, lọc loại và chuyển tháng. Hóa đơn hàng tháng chỉ ghi vào sổ khi xác nhận đã trả. Thử khoản mua ở Tổng quan chỉ là mô phỏng. Xuất CSV theo tháng hoặc JSON toàn bộ sổ ở Dữ liệu & cài đặt. Khôi phục JSON sẽ có bước xác nhận trước khi thay thế sổ.

## Dữ liệu và giới hạn

- Dữ liệu lưu localStorage, không mã hóa trên máy; nếu chưa bật đồng bộ, dọn dữ liệu trình duyệt sẽ làm mất sổ. Đồng bộ không thay cho sao lưu: xóa nhầm cũng được đồng bộ. Sao lưu JSON định kỳ. Các thao tác đổi sổ có xác nhận, không tự sao lưu.
- Số dư và khả dụng dựa hoàn toàn vào sổ tự nhập, không kết nối ngân hàng. Khoản giữ tiết kiệm không thể hiện tiền thực đã chuyển.
- Đầu kỳ lưu theo tháng, không tự chuyển số dư tháng trước. Hạn mức danh mục dùng chung; mẫu hóa đơn áp dụng từ tháng tạo. Xóa mẫu sẽ bỏ khỏi mọi tháng, giữ lại các giao dịch đã trả.
- Chỉ hỗ trợ VND và một sổ. Các giao dịch tương lai trong backup không được tính trước ngày phát sinh. Nhập từ UI chỉ cho phép đến hôm nay.
- Chưa có service worker/PWA.

## Cấu trúc

- `core.js`: mô hình, phân tích tiền nhập nhanh, kiểm tra backup và tính toán thuần.
- `app.js`: điều hướng, biểu đồ, forms, storage, backup và CSV.
- `sync.js`: gộp sổ, mã hóa, tài khoản và đồng bộ; `worker/index.js`: API `/api/vault` (sổ đã mã hóa), `/api/account` và `/api/login`; `migrations/`: bảng D1.
- `wrangler.jsonc`, `.assetsignore`, `_headers`: cấu hình Cloudflare, danh sách file được đưa lên web, header bảo mật.
- `styles.css`: giao diện responsive; `server.mjs`: HTTP server chỉ phục vụ tài nguyên app trên loopback.
- `PLAN.md`: nguồn nghiên cứu, quyết định sản phẩm và roadmap.
- `tests/`: kiểm tra nghiệp vụ, giao diện và đồng bộ (Worker thật trên SQLite) bằng Node test runner.

```powershell
npm test
npm run check
```
