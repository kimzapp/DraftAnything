# Nhớ Từ

Sổ từ vựng IELTS / TOEIC bằng tiếng Việt: flashcard, gõ đáp án, điền khuyết và lịch ôn FSRS. Dữ liệu lưu trong IndexedDB của trình duyệt, không cần tài khoản hoặc API key.

## App Windows

Bản Windows có cửa sổ riêng và không cần Node.js/terminal khi sử dụng. Bộ cài và bản portable được tạo tại `release/`. Xem **[WINDOWS.md](WINDOWS.md)** để chọn file chạy, chuyển sổ JSON từ web và tạo lại bộ cài.

## App Android

Project Android dùng Capacitor và SQLite, chạy offline từ APK. Xem [hướng dẫn cài, chuyển sổ và build Android](ANDROID.md).

## Chạy app

Cần **Node.js 24 trở lên**. Workspace hiện đã cài dependency và tạo bản build. Bấm **`start.cmd`**, hoặc chạy trong thư mục `nho-tu`:

```powershell
npm start
```

Mở **http://127.0.0.1:4174**. Giữ cửa sổ terminal khi học; Ctrl+C để dừng. Server chỉ lắng nghe trên máy này.

Nếu vừa tải source hoặc cần tạo lại bản build:

```powershell
npm ci
npm run build
npm start
```

Phát triển, không cần build hoặc cài lại app:

```powershell
npm run dev          # giao diện trong trình duyệt: http://127.0.0.1:4175
npm run dev:desktop  # app Windows chạy thẳng từ source
```

Cả hai tự cập nhật khi lưu file và dùng dữ liệu riêng, không đụng sổ thật. Chi tiết bản desktop trong [WINDOWS.md](WINDOWS.md). Không mở trực tiếp `index.html` bằng `file://`. Đổi cổng bằng `$env:PORT=4175` trước `npm start` nếu cần, nhưng cổng khác sẽ có kho dữ liệu trình duyệt khác.

## Buổi học đầu tiên

1. Ở **Hôm nay**, chọn IELTS, TOEIC hoặc Tất cả. Bấm một bộ mẫu, xem nội dung rồi chọn **Thêm bộ vào sổ**. Có 60 mục từ trong 6 bộ, mỗi bộ 10 mục: Education, Environment, Health, Office & Meetings, Travel, Recruitment.
2. Bấm **Bắt đầu buổi học**. Từ mới có bước xem nghĩa và ví dụ trước khi thử nhớ.
3. Gõ từ/cụm từ hoặc tự trả lời trên thẻ lật rồi mở đáp án. Gõ sai/dùng gợi ý sẽ dùng **Quên**. Khi nhớ đúng, chọn **Nhớ khó**, **Nhớ được** hoặc **Rất dễ** theo mức nhớ thực tế.
4. App lưu kết quả và thời điểm ôn tiếp. Thẻ học lại chờ đến hạn thật; không lặp tức thì để tăng thành tích. Bạn có thể dừng và quay lại.
5. Dùng **Cài đặt → Sao lưu JSON đầy đủ** để giữ từ vựng, lịch và lịch sử.

Mặc định tối đa 5 mục từ mới và 5 thẻ mới/ngày, buổi học mục tiêu 10 phút. Có thể chỉnh ở Cài đặt. Thời lượng là mục tiêu, không khóa buổi học. Ôn cũ đến hạn được ưu tiên và không bị giới hạn bởi mức thẻ mới.

**Quên** là không nhớ/nhớ sai. **Nhớ khó** vẫn là nhớ đúng. Mục tiêu nhớ 90% của FSRS là tham số dự đoán, không phải bảo đảm kết quả học hoặc điểm thi.

## Thẻ và bộ từ cá nhân

- **Thư viện từ → Thêm từ**: cần từ, nghĩa cụ thể và bộ từ. Nếu chưa có bộ, app mở bước tạo bộ trước. Có thể thêm IPA, loại từ, ví dụ, đáp án thay thế, tags và ghi chú collocation/word family.
- Để tạo điền khuyết: nhập câu ví dụ → bôi chọn đúng đoạn cần ẩn → **Ẩn đoạn đang chọn**. Đoạn chọn phải khớp từ hoặc một đáp án thay thế. Không chọn đoạn thì mặt hỏi dùng nghĩa tiếng Việt.
- Thẻ chính có thể là gõ đáp án hoặc thẻ lật. Bật thêm thẻ Anh → Việt nếu muốn; thẻ này có lịch riêng và được hoãn tới ngày sau khi thẻ cùng từ đã xuất hiện hôm nay.
- Gõ đáp án chỉ bỏ khác biệt hoa/thường, khoảng trắng và dạng dấu nháy. Không bỏ lỗi chính tả hoặc tự nhận mọi từ đồng nghĩa là đúng. Với câu hỏi nhiều đáp án hợp lý, khai báo thêm đáp án hoặc dùng thẻ tự đánh giá.
- Tìm kiếm theo từ/nghĩa, lọc theo IELTS/TOEIC, bộ, nhãn và trạng thái. Bấm tên từ để xem mà không đổi lịch. Bấm biểu tượng bút để sửa, tạm ngưng hoặc xóa từ.
- Khi sửa có lựa chọn giữ lịch hoặc đặt lại lịch và xóa lịch sử mục đó. Xóa từ/bộ từ xóa cả thẻ và lịch sử liên quan sau khi xác nhận.

**Hoàn tác** phục hồi lượt đánh giá gần nhất, lịch ôn và bộ đếm, kể cả sau khi tải lại giữa buổi. Kết thúc buổi, chỉnh thẻ, nhập từ hoặc khôi phục backup sẽ tạo ranh giới hoàn tác mới.

Phím tắt trên thẻ lật: **Space** mở đáp án; **1–4** đánh giá khi đáp án đã mở. Không áp dụng phím số khi đang nhập văn bản. Nút nghe dùng giọng tiếng Anh của thiết bị; thiếu giọng hoặc giọng không hoạt động sẽ có thông báo. Một số giọng cần mạng. Chưa có chấm phát âm.

## Dữ liệu và thống kê

- **JSON** giữ toàn bộ từ, thẻ, lịch sử, cấu hình và buổi đang học. Khôi phục kiểm tra cấu trúc, tham chiếu và phiên bản scheduler trước khi hỏi xác nhận thay sổ. Có nút tải backup sổ hiện tại tại bước này. Khôi phục xóa ranh giới hoàn tác cũ.
- **CSV/TSV UTF-8** cần dòng tiêu đề và hai cột từ/nghĩa. App cho mapping cột, xem trước, báo dòng lỗi, chọn bỏ qua hoặc giữ trùng; chỉ nhập các dòng hợp lệ đã báo. Dòng trùng xét theo từ + nghĩa + loại từ. Dung lượng nhập tối đa 10 MB, tối đa 10.000 dòng/lần.
- Cột được hỗ trợ: `term`, `meaning`, `example`, `pos`, `tags`, `collocation`, `english_definition`, `pronunciation`; tags ngăn bằng `;` hoặc `|`. Chỉ từ và nghĩa là bắt buộc. `pronunciation` chứa phiên âm IPA (ví dụ `/əˈtʃiːv/`), cũng nhận tiêu đề `ipa`; `english_definition` cũng nhận `english definition` hoặc `englishDefinition`. Collocation có thể chứa nhiều cụm, mỗi dòng một cụm; ô có dấu phẩy hoặc xuống dòng cần đặt trong dấu nháy kép. Có nút tải file CSV mẫu. CSV tạo thẻ mới, không nhập lịch sử hoặc hứa tương thích nguyên vẹn với Anki.
- Định nghĩa tiếng Anh, collocation và IPA có trong form thêm/sửa, chi tiết từ, đáp án học và xuất CSV/JSON. Định nghĩa tiếng Anh và collocation mỗi trường tối đa 2.000 ký tự; IPA tối đa 200 ký tự. App lưu phiên âm do người dùng cung cấp, chưa tự tạo hoặc kiểm chứng phiên âm. Dữ liệu/backup cũ thiếu hai trường mới được đọc với giá trị rỗng, giữ nguyên lịch ôn và ghi chú cũ.
- CSV xuất chỉ giữ từ vựng. Nội dung giống công thức bảng tính được thêm dấu nháy đơn ở đầu để tránh bị thực thi khi mở bằng phần mềm bảng tính; khi nhập lại, cần xem và bỏ dấu này nếu phù hợp. Dùng JSON để phục hồi nguyên vẹn.
- Tỷ lệ nhớ chỉ dùng lượt ôn định kỳ đầu tiên của mỗi thẻ trong ngày, loại lượt học/học lại và luyện thêm. Có số mẫu, khoảng ngày và phân biệt lượt gõ/tự đánh giá. Chưa có dữ liệu thì hiển thị “—”.
- “Từ đã bắt đầu” đếm mục từ duy nhất; hai thẻ của một từ không thành hai mục từ. Chuỗi ngày tính toàn sổ, còn hoạt động và tỷ lệ có thể lọc theo mục tiêu.
- Từ khó là từ tự đánh dấu hoặc bị Quên ở ít nhất 3 ngày trong 7 ngày gần nhất. App chỉ đề nghị xem lại cách viết thẻ, không tự xóa.

Múi giờ sổ mặc định `Asia/Bangkok`. Ngày học nhóm theo múi giờ này, timestamp lưu UTC. Đổi múi giờ làm đổi các nhóm ngày và giới hạn trong ngày; không đổi ngày đến hạn đã lưu. Sổ không tự đặt lại lịch sau nhiều ngày nghỉ.

## Lưu trữ và giới hạn

Dữ liệu chỉ nằm trong profile trình duyệt của địa chỉ/cổng hiện tại, chưa mã hóa hoặc đồng bộ. Dọn dữ liệu trình duyệt có thể mất sổ. Dùng cùng `http://127.0.0.1:4174` mỗi lần, sao lưu JSON định kỳ; `localhost` và cổng khác là các origin khác nhau.

Chỉ một tab có quyền ghi khi trình duyệt hỗ trợ Web Locks. Tab thứ hai chỉ xem, nhận cập nhật và cần tải lại sau khi đóng tab thứ nhất để tiếp tục học. Transaction IndexedDB còn kiểm tra revision để ngăn ghi đè từ dữ liệu cũ. Lưu lỗi không chuyển thẻ hoặc báo đã lưu.

Lõi học không gọi dịch vụ ngoài; sau khi cài/build có thể dùng với server cục bộ mà không cần Internet. Chưa có PWA/service worker, nên vẫn cần server và tài nguyên cục bộ khi tải trang. Responsive hỗ trợ màn hình nhỏ; bản localhost này chưa cung cấp cách truy cập/đồng bộ từ điện thoại.

Đây là app hỗ trợ từ vựng, chưa phải hệ luyện đề, luyện hội thoại, chấm IELTS/TOEIC hoặc đánh giá câu tự do. Bộ mẫu và ví dụ tự soạn, không phải đề hoặc danh sách từ chính thức. AI, nội dung nghe, PWA và đồng bộ nằm ở [kế hoạch sản phẩm](docs/2026-12-14-product-plan.md). Kế hoạch bản Android nằm tại [kế hoạch Android](docs/2026-12-18-android-plan.md).

## Kiểm tra và cấu trúc

```powershell
npm test
npm run check
npm run build
npm run test:e2e
```

E2E dùng Chrome cài tại `C:\Program Files\Google\Chrome\Application\chrome.exe`. Nếu ở vị trí khác, đặt `$env:CHROME_PATH` tới file thực thi trước khi chạy. Bộ test tự khởi động server ở cổng 4174; hãy đóng server đang dùng cổng này trước. Test dùng profile tạm, không thay đổi sổ của người dùng.

Kết quả bàn giao 14/12/2026: 23/23 kiểm tra nghiệp vụ/lưu trữ và giao thức desktop đạt; 6/6 luồng Chrome và 6 nhóm kiểm tra executable Windows đạt; `check` và `build` đạt. Đã xem ảnh desktop/mobile và app Windows, chưa thử trên điện thoại thật hoặc mọi giọng đọc hệ điều hành. Chi tiết đóng gói và giới hạn xác minh trong `WINDOWS.md`.

- `src/core/`: mô hình, adapter FSRS, hàng đợi, nghiệp vụ thẻ/buổi học, thống kê.
- `src/data/`: IndexedDB transaction, CSV/JSON, 60 mục từ mẫu.
- `src/ui/`, `src/styles.css`, `src/app.ts`: giao diện và điều phối thao tác.
- `tests/`: kiểm tra nghiệp vụ và lỗi lưu trữ; `tests/browser/`: luồng browser desktop/mobile.
- `server.mjs`, `start.cmd`: phục vụ bản build trên loopback.
- `artifacts/`: ảnh chụp từ các luồng kiểm tra giao diện.
- `docs/`: các kế hoạch đặt tên theo ngày lập (`YYYY-MM-DD`), gồm [kế hoạch sản phẩm](docs/2026-12-14-product-plan.md) và [kế hoạch Android](docs/2026-12-18-android-plan.md).

Dependency được khóa bằng phiên bản cụ thể và `package-lock.json`: `ts-fsrs@6.0.1`, model `FSRS-7`, retention `0.90`, không tối ưu tham số cá nhân. Giấy phép runtime được sinh ở `public/THIRD-PARTY-NOTICES.txt` và có trong bản build. Backup hiện hỗ trợ schema 1 với cấu hình scheduler này; file khác phiên bản bị từ chối, chưa có migration từ phiên bản app khác.
