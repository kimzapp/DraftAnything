# Nhớ Từ — kế hoạch bản Android

Ngày lập 18/12/2026. Xem trạng thái triển khai và hướng dẫn build tại [ANDROID.md](../ANDROID.md).

Kế hoạch sản phẩm gốc: [2026-12-14-product-plan.md](2026-12-14-product-plan.md).

## 1. Mục tiêu và phạm vi bản đầu

Tạo ứng dụng Android cài trực tiếp bằng APK, học và quản lý từ vựng offline, dùng lại giao diện TypeScript/HTML/CSS và lõi FSRS hiện có. Không cần bật máy tính hoặc chạy Node.js khi sử dụng.

Giả định lập kế hoạch: ưu tiên dùng cá nhân, một người phát triển, chuyển sổ bằng JSON. Chưa đưa đăng nhập, đồng bộ tự động, AI, chấm phát âm hoặc phát hành Google Play vào bản đầu. Nhắc ôn bằng thông báo là giai đoạn sau khi vòng học và lưu trữ ổn định.

Bản đầu bao gồm:

- Hôm nay, học/ôn, thư viện, tiến độ và cài đặt; giữ các quy tắc FSRS hiện tại.
- Tạo/sửa/xóa bộ từ và mục từ; IPA, collocation, định nghĩa tiếng Anh, ví dụ, tags, điền khuyết và đáp án thay thế.
- Lật thẻ, gõ đáp án, bốn mức đánh giá, hoàn tác và tiếp tục buổi học.
- Nhập CSV/TSV, xuất CSV, sao lưu/khôi phục JSON bằng trình chọn file Android.
- Nghe từ/câu bằng giọng tiếng Anh do thiết bị cung cấp; học bằng chữ vẫn hoạt động khi thiếu giọng.
- Lưu trên thiết bị, mở lại sau khi đóng app và cập nhật APK vẫn giữ dữ liệu đã lưu thành công.

## 2. Quyết định kiến trúc

### Đóng gói bằng Capacitor

Capacitor có thể bổ sung vào web app hiện có với thư mục build và `index.html`; phù hợp với Vite và `dist/` của dự án. Dùng lại `src/core/`, mô hình dữ liệu và bộ kiểm thử nghiệp vụ. Android bổ sung phần chứa WebView và cầu nối cho lưu trữ, file, giọng đọc, vòng đời. [Tài liệu tích hợp](https://capacitorjs.com/docs/getting-started).

Tài nguyên giao diện đóng gói trong APK. Cấu hình dự kiến: `appId: vn.nhotu.app`, `appName: Nhớ Từ`, `webDir: dist`. Giữ hostname/scheme nội bộ cố định; bản release không đặt `server.url` tới máy tính hoặc dịch vụ ngoài. [Cấu hình Capacitor](https://capacitorjs.com/docs/config).

Mức hỗ trợ dự kiến: Android 8.0/API 26 trở lên theo tài liệu Capacitor hiện hành. Phiên bản Capacitor, plugin, Android SDK, Gradle và JDK sẽ được kiểm tra tương thích, khóa cụ thể ở bước thử kỹ thuật; cần phân biệt minSdk hỗ trợ máy cũ và targetSdk phục vụ build/phát hành. Giao diện đang build cho ES2022 nên cần kiểm tra WebView thực tế và điều chỉnh build target hoặc fallback cho API còn thiếu. [Android support](https://capacitorjs.com/docs/android), [môi trường phát triển](https://capacitorjs.com/docs/getting-started/environment-setup).

### Lưu dữ liệu Android bằng SQLite

Chọn SQLite trong vùng dữ liệu riêng của app cho Android. Web và Windows tiếp tục dùng IndexedDB. Capacitor nêu các giới hạn của lưu trữ WebView, giới hạn dung lượng phù hợp của Preferences và SQLite là lựa chọn cho dữ liệu lớn; lịch sử ôn tăng dần nên không đưa toàn bộ sổ vào Preferences. Đây là lựa chọn thiết kế của dự án. [Hướng dẫn lưu trữ](https://capacitorjs.com/docs/guides/storage).

Để giới hạn thay đổi ban đầu:

- Tách giao diện `StateStore` có `load()` và `save(next, expectedRevision)` khỏi cách mở IndexedDB; inject store theo nền tảng.
- Android dùng cầu nối Kotlin hẹp qua Capacitor, dựa trên SQLite có sẵn của Android; không cung cấp API chạy SQL tùy ý cho giao diện.
- `app_state` giữ revision và phiên bản dữ liệu. `state_payload` giữ các phần của snapshot và dùng gzip cho snapshot lớn. Sau thử nghiệm sổ lớn, thêm `study_patches` để ghi từng thay đổi của buổi học, lượt ôn và hoàn tác. Thay đổi thư viện và các lần gộp định kỳ ghi lại snapshot, xóa phần thay đổi đã gộp trong cùng transaction.
- Kiểm tra revision và cập nhật revision/payload trong cùng transaction; tuần tự hóa các lần lưu ở tầng ứng dụng. Chỉ chuyển thẻ/báo thành công sau khi transaction hoàn tất.
- Phân biệt phiên bản database với `AppState.schemaVersion`. Giữ backup schema 1 và cấu hình scheduler hiện tại khi chưa có thay đổi dữ liệu cần migration.
- Validate dữ liệu khi tải và khôi phục. Nếu dữ liệu lỗi, hiển thị phục hồi/xuất dữ liệu thô; không âm thầm thay bằng sổ rỗng.
- Giữ nguyên ID, lịch, timestamps UTC, múi giờ và cấu hình FSRS khi chuyển qua JSON.
- Đo thời gian đọc/ghi với 10.000 mục từ và 100.000 lượt ôn. Mốc tạm: ghi một đánh giá p95 dưới 500 ms trên máy thử được ghi rõ; mở sổ lớn có trạng thái tải và không treo giao diện. Nếu ghi toàn bộ snapshot không đạt, thêm bước tách bảng và lưu phần thay đổi trước khi phát hành.

Dữ liệu riêng của app bị xóa khi gỡ ứng dụng; bản sao lưu do người dùng lưu ra vị trí khác mới phục vụ phục hồi sau khi gỡ. Cần ghi rõ điều này trong Cài đặt và cấu hình chính sách Android Auto Backup/device transfer, không mặc định coi sao lưu hệ thống là đồng bộ của app. [Vùng dữ liệu riêng](https://developer.android.com/training/data-storage/app-specific).

### Tách chức năng theo nền tảng

| Thành phần | Web/Windows | Android |
| --- | --- | --- |
| Lưu sổ | IndexedDB hiện có qua adapter | SQLite qua cầu nối native |
| Nhập file | HTML file input | Storage Access Framework, đọc `content://` |
| Xuất backup/CSV/mẫu/file lỗi | Blob và download | Trình lưu file hệ thống; chia sẻ là tùy chọn bổ sung |
| Giọng đọc | Web Speech API | Android TextToSpeech qua cầu nối native |
| Vòng đời/nút Back | Sự kiện trình duyệt | Capacitor App và điều hướng của ứng dụng |

## 3. Những phần cần làm riêng cho điện thoại

### File và chuyển sổ

- Dùng `ACTION_OPEN_DOCUMENT` và `ACTION_CREATE_DOCUMENT` qua plugin nội bộ cho CSV/TSV/JSON và file báo lỗi. Chỉ yêu cầu quyền với file người dùng chọn, không xin quyền truy cập toàn bộ bộ nhớ. [Storage Access Framework](https://developer.android.com/training/data-storage/shared/documents-files).
- Không dựa vào `a.download`/Blob URL để lưu file Android. Xử lý người dùng hủy, provider báo sai MIME, tên file Unicode, UTF-8/BOM và đọc/ghi thất bại.
- Giữ giới hạn CSV hiện có 10 MB/10.000 dòng; kiểm tra trước và trong khi đọc stream. Với JSON, thêm giới hạn dung lượng rõ ràng sau phép đo bộ dữ liệu lớn, cùng giới hạn cấu trúc hiện có; không đọc stream vô hạn khi provider không báo kích thước.
- Giữ preview/mapping cột và báo dòng lỗi. Chia lô xử lý nếu cần để giao diện không đứng khi nhập nhiều từ.
- Chuyển Windows sang Android: xuất JSON trên Windows → chuyển file sang điện thoại → chọn Khôi phục JSON → xem tóm tắt/xác nhận thay sổ. Kiểm tra cả chiều ngược lại.
- Khôi phục là thay sổ, không merge hai lịch sử. Tạo/lưu được backup sổ hiện tại trước khi thay thế nếu người dùng chọn giữ sổ cũ. Chọn nơi lưu file trên Drive không có nghĩa là app tự đồng bộ.

### Vòng đời và giao diện

- Back ưu tiên đóng bàn phím theo hành vi hệ thống, sau đó đóng modal, quay về màn trước; tại màn gốc dùng hành vi thoát Android. Form đang sửa có bảo vệ thay đổi chưa lưu. Không để bấm Back vô tình xác nhận xóa hoặc đánh giá thẻ.
- Dùng sự kiện foreground/background để làm mới hàng đợi đến hạn và dừng giọng đọc. Capacitor App hỗ trợ sự kiện vòng đời và nút Back. [App API](https://capacitorjs.com/docs/apis/app).
- Lượt đánh giá ghi ngay; lưu nháp câu trả lời có debounce ngắn và flush khi rời màn nếu hệ thống cho phép. Không dựa vào callback thoát app để bảo đảm dữ liệu. Sau khi bị kết thúc đột ngột, chỉ cam kết khôi phục thao tác đã commit; nháp đang chờ ghi có thể mất.
- Hàng đợi ghi dùng chung cho nháp và đánh giá để tránh revision conflict hoặc ghi đè session mới bằng nháp cũ. Hủy nháp cũ khi đổi thẻ, khôi phục hoặc kết thúc buổi.
- Kiểm tra mất/giữ Web Lock khi Activity background/recreate; không để app bị kẹt ở chế độ chỉ xem sau khi quay lại.
- Không tính thời gian nằm nền thành thời gian trả lời; giữ chính sách thời lượng buổi nhất quán với bản hiện tại. Qua ngày/đổi múi giờ không đặt lại lịch ôn.
- Điều chỉnh safe area, status/navigation bar, edge-to-edge và bàn phím che input; nút cảm ứng tối thiểu dự kiến 48 dp, modal cuộn được, không tràn ngang ở chiều rộng 360–430 dp.
- Input đáp án tiếng Anh tắt tự sửa, tự viết hoa và gợi ý khi WebView/bàn phím hỗ trợ; kiểm tra thực tế với bàn phím phổ biến. Không hứa chặn mọi gợi ý của mọi bàn phím.
- Thay thông báo Cài đặt vốn đang phân biệt desktop bằng `location.protocol` bằng nhận diện nền tảng, để Android hiển thị đúng vị trí và cách sao lưu.

### Phát âm

- Android dùng TextToSpeech của hệ điều hành qua adapter có liệt kê giọng, nói, dừng và xử lý khởi tạo bất đồng bộ. Không dựa vào việc WebView có `speechSynthesis`. [Android TextToSpeech](https://developer.android.com/reference/android/speech/tts/TextToSpeech).
- Ưu tiên giọng tiếng Anh có dữ liệu offline; thiếu engine/giọng thì hướng dẫn mở cài đặt giọng đọc và tiếp tục học bằng chữ. Không cam kết có giọng offline sẵn trên mọi máy.
- Lưu lựa chọn giọng riêng theo nền tảng hoặc fallback nếu ID giọng từ Windows không tồn tại trên Android. Dừng phát khi chuyển thẻ, đưa app xuống nền hoặc phát câu mới.

## 4. Trình tự triển khai và nghiệm thu

Ước lượng cho một người phát triển, chưa gồm thời gian chờ thiết bị/tải SDK hoặc phát hành cửa hàng. Mỗi bước chỉ bắt đầu sau khi các phụ thuộc cần thiết đạt.

| Bước | Công việc | Nghiệm thu | Ước lượng |
| --- | --- | --- | --- |
| 0. Thử kỹ thuật | Kiểm tra môi trường; khóa runtime; thêm Capacitor/Android; thử cầu nối SQLite, file và TTS; rà API WebView | APK debug mở từ tài nguyên đóng gói ở chế độ máy bay; một thẻ lưu/mở lại; chọn/lưu file được; xác định các chênh lệch API | 1–2 ngày |
| 1. Lưu trữ | `StateStore`, SQLite và revision/transaction; load/validate; xử lý lỗi/migration; đo snapshot lớn | Học → force-stop → mở lại không mất lượt đã xác nhận; lỗi lưu không chuyển thẻ; không ghi lặp; quyết định có cần tách bảng | 2–3 ngày |
| 2. Trải nghiệm Android | Bàn phím, safe area, Back, foreground/background, nháp session, native TTS | Học/gõ/undo; khóa màn hình/đổi app/quay lại; form/modal và phát âm hoạt động đúng trên máy thật | 2–3 ngày |
| 3. File và chuyển sổ | Nhập CSV/TSV, backup/restore JSON, xuất CSV/mẫu/file lỗi qua SAF | Chuyển sổ Windows ↔ Android giữ ID, nội dung, lịch sử và lịch; file lỗi/hủy không thay đổi sổ | 1–2 ngày |
| 4. Kiểm thử và đóng gói | Hồi quy web/Windows; kiểm tra Android trên emulator/máy thật; ký release; thử cập nhật APK | APK release cài mới và cập nhật tại chỗ giữ dữ liệu; hướng dẫn và báo cáo kiểm thử đi kèm | 2–3 ngày |

Tổng dự kiến: **8–13 ngày công**, thêm **2–3 ngày dự phòng** nếu phát sinh chênh lệch WebView, provider file hoặc hiệu năng lưu snapshot. Nếu phải tách toàn bộ bảng dữ liệu, ước lượng lại sau bước 1 trước khi mở rộng phạm vi.

Các file dự kiến bổ sung/chỉnh sửa:

```text
capacitor.config.ts
android/                              # project Android và các plugin native nội bộ
src/platform/                         # nhận diện nền tảng, file, TTS, lifecycle
src/data/state-store.ts               # hợp đồng lưu sổ
src/data/storage.ts                   # adapter IndexedDB
src/data/android-store.ts             # adapter SQLite native
src/app.ts, src/ui/views.ts           # inject adapter và luồng Android
src/styles.css, index.html            # viewport, safe area, bàn phím
tests/                               # transaction, vòng đời, import/export và hồi quy
package.json, package-lock.json       # Capacitor và lệnh build
ANDROID.md                           # cài đặt, build, backup và giới hạn đã xác minh
```

## 5. Ma trận kiểm thử bắt buộc

- Thiết bị: emulator API thấp nhất mục tiêu với WebView tương thích, emulator Android mới tại thời điểm build và ít nhất một điện thoại thật. Ghi model, Android và WebView trong báo cáo; không thay kiểm thử máy thật bằng viewport Chrome.
- Luồng học: tạo bộ/từ, lật/gõ, đúng/sai/gợi ý, 4 mức, undo, luyện thêm, thẻ cùng từ, giới hạn ngày, qua nửa đêm và tiếp tục buổi học.
- Dữ liệu: đóng/mở, force-stop sau commit, Activity recreate, khởi động lại điện thoại, ghi lỗi, dữ liệu hỏng, ghi nối tiếp/bấm nhanh, cập nhật APK cùng chữ ký.
- File: CSV có dấu phẩy/nháy/xuống dòng/IPA/Unicode/BOM, dòng lỗi/trùng, giới hạn dung lượng; JSON sai schema/scheduler/tham chiếu, provider hủy hoặc mất quyền. Kiểm tra input lớn không làm mất sổ cũ.
- Chuyển sổ: so sánh nội dung JSON hai chiều với các khác biệt được giải thích như revision/ranh giới hoàn tác; giữ nguyên lịch sử và trạng thái FSRS.
- Thiết bị: mạng tắt từ lần mở đầu sau cài, thiếu giọng tiếng Anh, giọng cần mạng, bàn phím mở, chữ lớn, TalkBack, nút Back/cử chỉ, xoay màn hình, đưa app xuống nền rồi quay lại.
- Hiệu năng: sổ rỗng, sổ thông thường và 10.000 từ/100.000 lượt ôn; đo thời gian mở, lưu, tìm kiếm, preview import và xuất backup trên thiết bị được nêu rõ.
- Hồi quy: chạy lại unit/integration, TypeScript/build, E2E hiện có; xác minh web và Windows vẫn dùng đúng kho dữ liệu/luồng download cũ.

## 6. Đóng gói và bàn giao

- Bàn giao APK release đã ký, SHA-256, version/build manifest, hướng dẫn cài/cập nhật/chuyển sổ và báo cáo thiết bị đã kiểm tra.
- Giữ applicationId và khóa ký ổn định giữa các bản để cập nhật tại chỗ; tăng `versionCode`. Android yêu cầu APK được ký để cài/cập nhật. [Ký ứng dụng](https://developer.android.com/studio/publish/app-signing).
- Keystore và mật khẩu đặt ngoài repository và thư mục bàn giao công khai; sao lưu khóa ký riêng. Tắt WebView debugging trong release, chặn điều hướng nội bộ ra nội dung không thuộc app, kiểm tra phạm vi API native và quyền manifest.
- Cập nhật các thông báo lưu dữ liệu/backup và giấy phép runtime. Không gọi bản build là đã thử trên điện thoại nếu mới chỉ chạy emulator.
- Bàn giao APK để cài trực tiếp. Phát hành công khai thuộc giai đoạn sau.

## 7. Giai đoạn sau

1. Nhắc ôn bằng thông báo cục bộ, giờ yên lặng, xử lý quyền và lịch nhắc sau khởi động lại; ưu tiên nhắc theo ngày trước khi tính lịch nhắc cho từng thẻ.
2. Đồng bộ Windows ↔ Android: thiết kế tài khoản/backend, nhận diện thiết bị, revision, sự kiện đánh giá và quy tắc giải quyết xung đột; không coi upload/ghi đè một file JSON là đồng bộ hai chiều.
3. Google Play: tạo AAB, cấu hình Play App Signing phù hợp với chiến lược chữ ký APK, chuẩn bị trang ứng dụng và thông tin dữ liệu; kiểm tra lại target API, yêu cầu thử nghiệm và quy định tại thời điểm phát hành. Thời gian chờ xét duyệt không nằm trong ước lượng APK.

Các mặc định có thể điều chỉnh trước khi triển khai: Android tối thiểu theo điện thoại thực tế, ưu tiên APK hay Google Play, cần nhắc ôn ngay ở bản đầu hay không, và cần đồng bộ tự động hay chấp nhận chuyển JSON thủ công.
