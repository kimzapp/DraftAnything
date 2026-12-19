# Nhớ Từ trên Android

Nhớ Từ đóng gói giao diện và lõi FSRS trong APK. Có thể mở app, thêm từ, học và ôn khi tắt mạng. Giọng đọc tiếng Anh lấy từ Android. Hãy cài giọng cục bộ trong **Cài đặt giọng đọc Android** nếu muốn nghe khi không có mạng.

## Cài và cập nhật

- Tải APK `NhoTu-1.0.0-release.apk` trong thư mục `release/android/` của bản bàn giao. Mở file trên Android và cho phép cài từ nguồn đã dùng để mở file nếu hệ thống yêu cầu.
- Cài bản mới lên bản cũ để giữ sổ, với cùng mã ứng dụng `vn.nhotu.app` và cùng khóa ký. Nên sao lưu JSON trước khi cập nhật. Gỡ app hoặc xóa dữ liệu app sẽ xóa sổ trên điện thoại.
- Bản debug và bản release dùng chữ ký khác nhau. Để chuyển từ một bản debug sang release, sao lưu JSON trước, sau đó cài release và khôi phục file.
- Yêu cầu Android 8.0/API 26 trở lên và WebView Chromium 98 trở lên. Cập nhật Android System WebView hoặc Chrome nếu app báo giao diện không mở được.

## Chuyển sổ và nhập từ

1. Trên Windows, mở **Cài đặt → Sao lưu JSON đầy đủ** và chép file `.json` sang điện thoại.
2. Trên Android, mở **Cài đặt → Khôi phục từ JSON**. Chọn file, xem số mục từ, thẻ, lượt ôn và xác nhận thay sổ. Nếu điện thoại đã có sổ, lưu một bản sao của sổ đó trước khi xác nhận.
3. Để chuyển về Windows, xuất JSON từ Android vào thư mục bạn chọn, chép file sang máy tính và dùng **Khôi phục từ JSON** trên Windows.

JSON giữ từ vựng, lịch ôn FSRS, lịch sử và buổi học. Khôi phục thay sổ hiện tại. Để bổ sung mục từ vào sổ hiện có, dùng **Nhập CSV / TSV** và chọn bộ từ đích. CSV/TSV giới hạn 10 MB và 10.000 dòng mỗi lần. Android dùng trình chọn file hệ thống cho cả nhập và xuất.

Sổ Android lưu trong SQLite riêng của ứng dụng. Snapshot lớn được nén khi lưu, còn thao tác học và hoàn tác ghi riêng phần thay đổi cùng số revision. Định dạng JSON sao lưu dùng chung với Windows. Một số bàn phím vẫn có thể đề xuất từ tiếng Anh trong ô trả lời. Nếu hệ điều hành đóng app lúc nháp đang chờ ghi, mở lại sẽ thấy lần lưu gần nhất.

## Build

Cần Node.js 24+, Android Studio với JDK 21, Android SDK API 37.0 và Android SDK Build Tools 36.0.0 theo mặc định của AGP. Gradle Wrapper trong project ghim Gradle 9.8.2. Có thể dùng SDK command-line tools với `JAVA_HOME` và `ANDROID_HOME` trỏ tới JDK và SDK tương ứng. [Môi trường Capacitor](https://capacitorjs.com/docs/getting-started/environment-setup).

```powershell
npm ci
npm run build:android:debug
```

Lệnh build web, đồng bộ `dist/` sang Android, chạy Gradle và ghi APK cùng SHA-256 vào `release/android/`. Có thể dùng `npm run android:sync` rồi mở thư mục `android/` trong Android Studio.

Để build release, đặt các biến môi trường `NHOTU_KEYSTORE` (đường dẫn tuyệt đối), `NHOTU_STORE_PASSWORD`, `NHOTU_KEY_ALIAS` và `NHOTU_KEY_PASSWORD`. Chạy `npm run build:android`. Cất khóa và thông tin mở khóa ở nơi an toàn để ký các lần cập nhật. [Ký APK Android](https://developer.android.com/studio/publish/app-signing).

Khóa của bản bàn giao nằm trong `%LOCALAPPDATA%\NhoTu\Signing\nho-tu.p12`, alias `nho-tu`. File `password.clixml` cùng thư mục lưu mật khẩu được Windows bảo vệ và có thể đọc bằng tài khoản Windows đã tạo khóa. Khi sao lưu khóa sang máy khác, cần lưu riêng mật khẩu theo cách có thể đọc trên máy đích.

## Kiểm tra

- `npm test`, `npm run check`, `npm run test:e2e` kiểm tra các phần dùng chung với web và Windows.
- Sau `npm run android:sync`, dùng `android\gradlew.bat -p android :app:connectedDebugAndroidTest` trên Windows với emulator hoặc thiết bị kiểm thử. Bài kiểm tra SQLite ghi snapshot Unicode lớn hơn giới hạn một dòng CursorWindow, mở lại database và thử ghi với revision cũ.
- `scripts/test-android.mjs` chạy luồng học trên emulator mới cài APK debug. Đặt `NHOTU_TEST_EMULATOR` thành mã emulator ADB, ví dụ `emulator-5562`, và `NHOTU_ADB` nếu `adb` chưa có trong `PATH`. Đặt thêm `NHOTU_TEST_DOCUMENTS=1` nếu image có trình chọn file Android. Kết quả ghi vào `artifacts/android/`.

Kết quả đã xác minh trên emulator Android 17 gồm khởi động khi bật chế độ máy bay, học và lưu FSRS, giữ nháp khi chuyển app, đọc lại sổ sau force-stop, ghi snapshot Unicode lớn và từ chối ghi bằng revision cũ. Nhập CSV qua trình chọn file Android giữ đúng tiếng Việt, IPA và BOM. Sao lưu và khôi phục JSON giữ ID, từ, thẻ, lịch FSRS, lịch sử và phiên học. Bản APK đã xác minh chữ ký v2 và SHA-256. Kiểm tra hồi quy đạt 27 unit/integration, 7 luồng web và 6 luồng trong bản Windows đóng gói. Chưa kiểm tra trên điện thoại thật hoặc WebView của Android 8.

Đã cài APK đã ký đè lên bản trước với cùng mã ứng dụng và khóa ký. Khi mở bản mới, SQLite chuyển từ schema 1 sang schema 2 và giữ nguyên sổ thử với 11 mục từ, 11 thẻ và 1 lượt ôn. Báo cáo nằm trong `artifacts/android/release-test.json`.

Với 10.000 từ và 100.000 lượt ôn, bài đo trên emulator Android 17 ghi phần thay đổi của mỗi lượt ôn trong 23–66 ms qua 5 lần thử. Lưu toàn bộ snapshot mất 3,8 giây và mở sổ trong WebView mất 8 giây. Đây là số đo trên dữ liệu tổng hợp và emulator. Báo cáo luồng tập tin và sổ lớn nằm trong `artifacts/android/final-files/smoke-report.json` và `artifacts/android/large-storage/smoke-report.json`.
