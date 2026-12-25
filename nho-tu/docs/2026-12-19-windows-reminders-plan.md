# Kế hoạch chạy nền và nhắc ôn trên Windows

Nhớ Từ sẽ có thể tự mở ẩn sau khi người dùng đăng nhập Windows, tiếp tục theo dõi lịch ôn khi cửa sổ đã đóng và gửi thông báo Windows khi có thẻ đến hạn. Bản cài NSIS là mục tiêu nghiệm thu đầy đủ. Bản portable sẽ được kiểm tra riêng về khả năng hiển thị thông báo sau khi mở thủ công.

## Hành vi đề xuất

Thêm mục **Cài đặt → Chạy nền và nhắc ôn**. Người dùng có thể bật từng tùy chọn khi cần.

| Tùy chọn | Hành vi |
| --- | --- |
| **Khởi động cùng Windows** | Sau khi đăng nhập, Nhớ Từ mở ẩn và hiện biểu tượng ở khu vực thông báo. Mở từ Start Menu sẽ đưa cửa sổ hiện có lên trước. |
| **Tiếp tục chạy khi đóng cửa sổ** | Nút **X** đưa Nhớ Từ xuống khu vực thông báo khi tùy chọn được bật. Menu biểu tượng có **Mở Nhớ Từ** và **Thoát**. Chọn **Thoát** sẽ dừng bộ nhắc đến lần mở tiếp theo. |
| **Nhắc khi có thẻ đến hạn** | Bật hoặc tắt nhắc ôn cho đến khi người dùng đổi lại. Khi bật, có thể chọn **Tạm dừng 1 giờ**, **Tạm dừng đến ngày mai** hoặc **Bật lại ngay**. Hiển thị thời điểm nhắc trở lại theo múi giờ sổ học. |

Thông báo có dạng “Bạn có 8 thẻ cần ôn”. Bấm vào thông báo sẽ mở **Học & ôn** để người dùng tiếp tục buổi hiện tại hoặc bắt đầu ôn. Khi máy thức dậy hoặc hết thời gian tạm dừng, app kiểm tra lại lịch hiện tại và gộp các thẻ đủ điều kiện vào một thông báo.

## Các bước triển khai

1. **Kiểm chứng trên bản cài thật — 0,5 ngày.** Thử thông báo Windows, thao tác bấm thông báo và khởi chạy ẩn trên tài khoản thử. Kiểm tra shortcut Start Menu do NSIS tạo để xác nhận thông tin kích hoạt và `AppUserModelID` khớp với ID `vn.nhotu.app` hiện có. Kiểm tra song song bản portable trên máy sạch để xác định khả năng hỗ trợ thông báo của gói này. [Tài liệu thông báo Windows của Electron](https://www.electronjs.org/docs/latest/tutorial/notifications#windows)
2. **Chạy nền và khởi động cùng Windows — 0,5–1 ngày.** Thêm `Tray` vào [tiến trình chính](../desktop/main.cjs), xử lý nút **X**, **Thoát**, mở lại và chạy một phiên duy nhất. Dùng `setLoginItemSettings` để đăng ký đường dẫn bản cài với đối số chạy nền và đọc lại trạng thái Windows trước khi hiển thị công tắc. Kiểm tra việc dọn đăng ký khi gỡ bản cài. Bản đầu dùng bản cài NSIS cho tùy chọn tự khởi động. [Tray của Electron](https://www.electronjs.org/docs/latest/api/tray), [Đăng ký khởi động cùng hệ thống](https://www.electronjs.org/docs/latest/api/app#appsetloginitemsettingssettings-macos-windows)
3. **Nối lịch ôn với thông báo — 1–1,5 ngày.** Tái sử dụng `queue(state, now, 'all').due` trong [hàng đợi học](../src/core/queue.ts). Kết quả dùng toàn bộ sổ và giữ quy tắc hiện tại về thẻ mới, từ tạm ngưng và thẻ cùng từ đang hoãn. Giữ IndexedDB làm nguồn dữ liệu, dùng cầu IPC giới hạn để renderer gửi thông tin cần cho bộ nhắc sau khi tải sổ và sau giao dịch lưu thành công. Tiến trình chính quản lý timer, yêu cầu tính lại tại hạn kế tiếp, khi qua ngày học và khi máy thức dậy. Kiểm tra lại trước khi gửi nếu lịch vừa đổi do chấm thẻ, hoàn tác, sửa từ, đổi múi giờ hoặc khôi phục sổ. Gộp thẻ đến hạn và lưu dấu theo ID thẻ cùng mốc hạn để tránh nhắc lại sau khi khởi động lại. Mục tiêu gửi đợt đầu trong một phút khi Windows đang thức và cho phép thông báo. Đề xuất giãn các đợt có thẻ mới đến hạn ít nhất 15 phút và tính lại số thẻ lúc gửi. [IPC của Electron](https://www.electronjs.org/docs/latest/tutorial/ipc), [Sự kiện máy thức dậy](https://www.electronjs.org/docs/latest/api/power-monitor#event-resume)
4. **Thêm tùy chọn và lưu trạng thái — 0,5–1 ngày.** Đưa các điều khiển vào [màn hình Cài đặt](../src/ui/views.ts) của bản Windows. Lưu tùy chọn nhắc, thời điểm hết tạm dừng và dấu đã nhắc trong profile Windows, ngoài dữ liệu sao lưu sổ. Khi bật lại, kiểm tra các thẻ vẫn đến hạn tại thời điểm đó. Phản ánh trạng thái Windows Startup Apps và báo lỗi rõ ràng nếu đăng ký thất bại. Web và Android tiếp tục dùng màn hình Cài đặt hiện tại.
5. **Đóng gói và nghiệm thu — 0,5–1 ngày.** Chạy `npm test`, `npm run check`, `npm run build:windows`, `npm run test:desktop` và `npm run test:portable`. Dùng bản cài NSIS thực tế để thử trong tài khoản Windows riêng, sau đó cập nhật [hướng dẫn Windows](../WINDOWS.md).

**Ước lượng ban đầu 3–5 ngày công.**

## Tiêu chí nghiệm thu

- Bật tự khởi động, đăng xuất rồi đăng nhập lại. App chạy ẩn, có biểu tượng và chỉ có một phiên khi mở lại. Tắt trong app hoặc trong Windows Startup Apps rồi kiểm tra lại sau lần đăng nhập kế tiếp.
- Bật chạy nền, bấm **X** rồi thử nhận thông báo khi cửa sổ đã ẩn. Bấm thông báo để mở **Học & ôn**. Chọn **Thoát** từ biểu tượng và xác nhận tiến trình cùng bộ nhắc đã dừng.
- Thử thẻ đến hạn, quá hạn, đã ôn, từ tạm ngưng và thẻ cùng từ đang hoãn. Số thẻ trên thông báo phải khớp hàng đợi tại lúc gửi. Thử lại sau hoàn tác, khôi phục sổ và tắt rồi mở app.
- Thử tạm dừng rồi khởi động lại app, tạm dừng qua ngày học, hết giờ tạm dừng sau khi máy ngủ và tắt nhắc cho đến khi bật lại. Trong thời gian tắt hoặc tạm dừng, số thông báo mới phải bằng 0.
- Thử Windows tắt quyền thông báo hoặc bật **Không làm phiền**. Nhớ Từ vẫn mở được và lịch ôn vẫn đúng. Thử gỡ bản cài và xác nhận mục Startup của ứng dụng đã được dọn, sổ học vẫn còn.
