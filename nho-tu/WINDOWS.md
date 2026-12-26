# Nhớ Từ cho Windows

App Windows 64-bit có cửa sổ và icon riêng. Người dùng không cần cài Node.js, Chrome hay mở terminal để học. Nội dung học và lịch ôn chạy bằng tài nguyên nằm trong app; một số giọng đọc có thể cần Internet.

## Chọn bản chạy

- **`release/NhoTu-Setup-1.0.0-x64.exe`**: bộ cài đề xuất. Mở file, chọn thư mục cài và hoàn tất. Có shortcut Nhớ Từ trên Desktop và Start Menu. Cài cho tài khoản Windows hiện tại.
- **`release/NhoTu-Portable-1.0.0-x64.exe`**: mở trực tiếp, không cần cài. Lần mở có thể mất thêm thời gian giải nén runtime. Dữ liệu vẫn lưu trong tài khoản Windows trên máy, không nằm cạnh file portable.

Hai bản dùng chung sổ học trên cùng tài khoản Windows. Để chuyển sang máy hoặc tài khoản khác, dùng JSON. Đóng app đang chạy trước khi đổi bản. Mở app lần nữa sẽ đưa cửa sổ hiện tại lên trước.

## Chạy nền và nhắc ôn

Sau khi cài, **Khởi động cùng Windows** và **Tiếp tục chạy khi đóng cửa sổ** được bật sẵn. Đổi trong **Cài đặt → Chạy nền và nhắc ôn**.

- App mở ẩn sau khi đăng nhập Windows. Nút **X** thu app xuống biểu tượng ở khu vực thông báo; lần đầu sẽ có thông báo cho biết app vẫn đang chạy. Nhấn biểu tượng để mở lại.
- Chọn **Thoát Nhớ Từ** trong menu biểu tượng để đóng hẳn. Khi app đã thoát, không có lời nhắc nào.
- Tắt Nhớ Từ trong **Startup Apps** của Windows thì công tắc trong app cũng chuyển sang tắt, và app không tự bật lại.

**Giờ nhắc học:** mặc định 20:00, đặt tối đa 6 giờ mỗi ngày theo đồng hồ máy. Đến giờ, app báo số từ mới còn lại trong ngày và số thẻ cần ôn; không còn gì thì không báo. Nếu máy đang tắt hoặc ngủ vào giờ hẹn, app báo bù một lần khi chạy lại trong cùng ngày. Xóa hết giờ để tắt loại nhắc này.

**Thẻ đến hạn:** ngoài giờ hẹn, thẻ vừa đến hạn ôn được gộp thành một thông báo, tối đa mỗi 15 phút, khi bạn không đang dùng cửa sổ app.

Bấm thông báo để mở **Học & ôn**. Có thể tạm dừng một giờ, tạm dừng đến giờ nhắc đầu tiên của ngày mai, hoặc tắt hẳn thông báo. Windows có thể ẩn thông báo theo cài đặt thông báo hoặc chế độ Không làm phiền.

Cài đè bản mới giữ nguyên thiết lập khởi động. Gỡ bản Setup sẽ xóa mục tự khởi động của Nhớ Từ. Bản portable chạy nền và nhắc được sau khi mở thủ công nhưng không đăng ký khởi động cùng Windows; khả năng hiện thông báo của bản portable tùy máy.

File tự build chưa có chữ ký số của nhà phát hành. Windows có thể hiện trạng thái nhà phát hành chưa xác định. Bản build này chưa được đưa lên Microsoft Store và chưa có tự cập nhật.

## Chuyển sổ từ bản web

App Windows có kho riêng; không tự đọc dữ liệu của Chrome/Edge hoặc ghi đè sổ web.

1. Mở bản web tại đúng địa chỉ đã học, ví dụ `http://127.0.0.1:4174`.
2. Vào **Cài đặt → Sao lưu JSON đầy đủ**, lưu file.
3. Mở Nhớ Từ Windows → **Cài đặt → Khôi phục từ JSON**, chọn file vừa lưu.
4. Kiểm tra số mục từ, thẻ và lượt ôn rồi xác nhận thay sổ trong app Windows.

JSON giữ từ, lịch ôn, lịch sử và buổi đang học. CSV chỉ dùng để chuyển danh sách từ. Việc khôi phục trong app không thay đổi sổ web cũ.

## Dữ liệu trên máy

Kho ứng dụng nằm tại **`%APPDATA%\NhoTu`**. Vẫn cần sao lưu JSON định kỳ; dữ liệu chưa mã hóa hoặc đồng bộ. Không xóa thư mục này nếu muốn giữ sổ. Bộ cài được cấu hình giữ dữ liệu khi gỡ app; hãy xuất JSON trước khi gỡ/cài lại để có bản sao riêng.

Nút sao lưu/xuất CSV mở hộp thoại lưu file Windows; khôi phục/nhập từ mở hộp chọn file. Giọng đọc dùng giọng tiếng Anh của thiết bị. Chưa có giọng phù hợp thì vẫn học bằng chữ.

Nhấn **Alt** để hiện menu. Menu có sao chép/dán, phóng to/thu nhỏ, tải lại giao diện và thoát. Phím học giữ như bản web: Space mở thẻ lật, 1–4 đánh giá sau khi mở đáp án.

## Tạo lại bản Windows từ source

Máy build cần Node.js 24+, kết nối mạng để tải dependency và công cụ đóng gói. Trong thư mục `nho-tu`:

```powershell
npm ci
npm run build:windows
```

Kết quả tại `release/`. Icon nhiều kích thước đã có trong `build/icon.ico`; nếu đổi logo, chạy `node scripts/create-windows-icon.mjs` (cần Chrome hoặc đặt `CHROME_PATH`).

Để chạy vỏ desktop khi phát triển:

```powershell
npm run desktop:runtime   # chỉ cần lần đầu
npm run dev:desktop
```

Cửa sổ có tiêu đề **[DEV] Nhớ Từ**, chạy song song được với app đã cài. Sửa `src/` thì giao diện tự tải lại; sửa `desktop/` thì app tự khởi động lại. F12 mở DevTools, Ctrl+C trong terminal để dừng. Đóng cửa sổ chỉ ẩn app xuống khay như bản thật.

Dữ liệu test nằm ở `.desktop-test/dev`; dừng app rồi xóa thư mục này để thử lại từ sổ trống. `npm run desktop` thì khác: lệnh này dùng chung dữ liệu với app đã cài, nên tránh dùng để test.

Để kiểm tra bản đã đóng gói:

```powershell
npm test
npm run check
npm run test:desktop
npm run test:portable
```

`test:desktop` mở `release/win-unpacked/NhoTu.exe` ở chế độ nền, dùng profile riêng dưới `.desktop-test/`. Kiểm tra học, đóng/mở lại, undo, native download và khôi phục JSON; không dùng sổ thật. Ảnh và báo cáo nằm tại `artifacts/windows/`.

Ứng dụng dùng Electron, renderer sandbox, context isolation và không cấp Node.js cho giao diện. Tài nguyên phục vụ qua giao thức nội bộ `nho-tu://app`, không cần server/cổng localhost. Không có preload hoặc cầu IPC cho quyền đọc file tùy ý. Điều hướng/popup ra ngoài app bị chặn.

## Trạng thái xác minh

Đã xác minh bản `release/win-unpacked/NhoTu.exe` trên Windows x64:

- `npm test`: **23/23 đạt**, gồm 21 kiểm tra nghiệp vụ/lưu trữ và 2 kiểm tra giao thức, điều hướng desktop.
- `npm run check` và bản build giao diện: **đạt**.
- `npm run test:desktop`: **6 nhóm kiểm tra đạt**, không có lỗi JavaScript: khởi động sandbox + IndexedDB/Web Locks, học TOEIC và lưu FSRS, đóng/mở lại giữ sổ, download JSON bằng cơ chế desktop, undo/khôi phục qua file và từ chối popup ngoài app.
- Đã xem ảnh giao diện thực tế từ executable tại `artifacts/windows/home.png`, `settings.png`. Profile thử và JSON thử đều nằm dưới `.desktop-test/`, tách khỏi sổ thật.
- Đã kiểm tra metadata executable: Nhớ Từ 1.0.0. Chưa chạy wizard để cài vào Programs hoặc thay đổi shortcut trên tài khoản người dùng; chưa kiểm tra trên Windows ARM hoặc một máy Windows khác.
- `npm run test:portable`: **đạt** trên chính file `NhoTu-Portable-1.0.0-x64.exe`. Đã mở, thêm bộ IELTS Health, thoát hoàn toàn rồi mở lại và xác nhận 10 mục từ còn nguyên. Báo cáo tại `artifacts/windows/portable-test-report.json`.

Đã hoàn tất cả hai file:

| File | Kích thước |
| --- | --- |
| `NhoTu-Setup-1.0.0-x64.exe` | 121.577.116 byte (khoảng 116 MiB) |
| `NhoTu-Portable-1.0.0-x64.exe` | 110.622.897 byte (khoảng 105,5 MiB) |

SHA-256 được ghi trong `release/SHA256SUMS.txt`; thông tin build tại `release/BUILD-INFO.json`. Báo cáo chạy app: `artifacts/windows/test-report.json`.
