# Nhớ Từ — kế hoạch sản phẩm và thực hiện

Kế hoạch mở rộng Android lập ngày 18/12/2026 nằm tại [kế hoạch Android](2026-12-18-android-plan.md). Xem hướng dẫn triển khai tại [ANDROID.md](../ANDROID.md).

Ngày nghiên cứu và triển khai: 14/12/2026. Trạng thái: đã hoàn thành MVP P0, có bản build chạy cục bộ. Kết quả kiểm tra và giới hạn thực tế ở cuối tài liệu.

Tên tạm: **Nhớ Từ**. Project độc lập tại `nho-tu/`.

## 1. Mục tiêu và giả định

Giúp người Việt nhớ và chủ động dùng được từ/cụm từ tiếng Anh qua những buổi học ngắn. Trọng tâm là nhớ lại sau một khoảng thời gian và dùng đúng ngữ cảnh; số lượt lật thẻ chỉ là dữ liệu hoạt động.

Kế thừa cách làm của `vi-nhe/PLAN.md`: nghiên cứu sản phẩm thực tế → chọn trải nghiệm cốt lõi → giới hạn MVP → chia bước triển khai → xác định kiểm tra và roadmap.

Các mặc định đề xuất, có thể điều chỉnh khi có thêm sở thích của người dùng:

- App web cá nhân, giao diện tiếng Việt, responsive cho desktop và màn hình điện thoại.
- Chạy tại máy, không cần đăng ký hoặc API trả phí; dữ liệu học lưu trong trình duyệt.
- Người dùng đã chọn trọng tâm **IELTS / TOEIC**. App có bộ từ và bộ lọc riêng cho hai hướng; mỗi buổi cho chọn IELTS, TOEIC hoặc cả hai. Chưa giả định band/điểm hiện tại, điểm mục tiêu hay ngày thi.
- Mặc định 10 phút mỗi buổi, tối đa 5 mục từ mới/ngày; đây là giới hạn khởi đầu có thể đổi, không phải cam kết thời gian hay hiệu quả học.
- MVP dành cho một người trên một trình duyệt. Truy cập từ điện thoại và đồng bộ giữa thiết bị là hạng mục riêng.

## 2. Ý tưởng tham khảo và quyết định áp dụng

Các nguồn dưới đây là nguồn chính thức của sản phẩm hoặc tác giả. Đây là tham khảo tính năng và phương pháp, không phải xếp hạng theo lượng người dùng. Chỉ kế thừa ý tưởng; nội dung mẫu và giao diện sẽ được soạn riêng.

| Nguồn | Điều đáng tham khảo | Áp dụng vào Nhớ Từ |
| --- | --- | --- |
| [Anki — Deck Options / FSRS](https://docs.ankiweb.net/manual/deck-options) | Lập lịch theo kết quả nhớ; cân bằng mức nhớ mục tiêu và lượng ôn | Hàng đợi đến hạn, 4 mức đánh giá rõ nghĩa, ưu tiên ôn cũ |
| [Quizlet — Spaced Repetition](https://help.quizlet.com/hc/en-ca/articles/48324742264077-Studying-with-Spaced-Repetition) | Lật thẻ, đánh giá, giới hạn thẻ mới và phím tắt | Luồng học ít thao tác; Space lật, phím 1–4 đánh giá |
| [Mochi Cards](https://www.mochi.cards/) | Lưu dữ liệu tại thiết bị, tags, phát âm và quản lý thẻ | Thư viện cá nhân dễ tìm, thêm từ nhanh, nghe phát âm khi có giọng đọc |
| [The Learning Scientists — Retrieval Practice](https://www.learningscientists.org/blog/2016/6/23-1) | Chủ động gọi lại kiến thức trước khi xem đáp án | Ẩn đáp án; bài gõ từ và tự trả lời trước khi lật |
| [SuperMemo — Twenty Rules](https://www.supermemo.com/en/blog/twenty-rules-of-formulating-knowledge) | Đơn giản hóa câu hỏi, điền khuyết, ví dụ cá nhân | Một nghĩa/cách dùng cho mỗi mục từ; câu ngắn, ngữ cảnh rõ |
| [Open Spaced Repetition — ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) | Thư viện FSRS có sẵn, giấy phép MIT | Dùng thư viện qua lớp adapter, giữ thông tin phiên bản và giấy phép |
| [IELTS — Writing preparation](https://ielts.org/take-a-test/preparation-resources/writing-test-resources) và [Speaking — Lexical Resource](https://takeielts.britishcouncil.org/prepare/speaking/tips-lexical-resource) | Phạm vi từ vựng, cách dùng phù hợp, collocation và paraphrase | Học cụm từ trong ngữ cảnh; ghi rõ sắc thái và cách dùng |
| [ETS — TOEIC Listening and Reading](https://www.ets.org/toeic/about/listening-reading.html) | Tiếng Anh nghe/đọc trong môi trường công việc | Bộ từ theo tình huống email, văn phòng, tuyển dụng và di chuyển |

Lựa chọn sản phẩm: một sổ từ vựng biết nhắc ôn và giúp luyện nhớ lại trong ngữ cảnh. Tập trung vào vòng học này trước khi bổ sung game, AI hay kho thẻ cộng đồng.

## 3. Vòng học hằng ngày

1. Mở **Hôm nay**: thấy số thẻ đến hạn, số mục từ mới có thể học và nút **Bắt đầu ôn**.
2. Ôn thẻ cũ đến hạn trước. Chia thành các buổi ngắn, có thể dừng và tiếp tục.
3. Nếu còn thời gian, xem trước một nhóm từ mới: nghĩa, cách dùng, ví dụ và phát âm tùy thiết bị.
4. Tự nhớ hoặc gõ câu trả lời trước khi mở đáp án. Sau phản hồi, lưu đánh giá và lịch ôn tiếp theo.
5. Kết thúc: hiển thị phần đã làm, phần còn đến hạn và lượt ôn ngắn sắp tới. Có thể thêm một từ vừa gặp trong ngày.

Ví dụ mục từ `put off` với nghĩa “trì hoãn”:

- Mặt hỏi: `We had to ___ the meeting until Friday.` Kèm gợi ý nghĩa “trì hoãn”; người học gõ cụm từ.
- Đáp án: `put off`, nghĩa, câu hoàn chỉnh, ghi chú cách dùng và nút nghe.
- Một nghĩa khác, nếu cần học, sẽ là mục riêng có ngữ cảnh riêng.
- Mỗi mục từ mặc định chỉ tạo một thẻ nhớ lại. Người dùng có thể bật thêm thẻ nhận diện Anh → Việt; mỗi thẻ có lịch riêng.

Nội dung theo mục tiêu:

- **IELTS:** từ theo chủ đề, collocation, word family và ghi chú văn phong. Ví dụ thẻ `reduce emissions`: điền từ trong `Public transport can help ___ emissions.` với gợi ý “giảm”. Thẻ paraphrase chỉ hỏi cụm ngắn có đáp án đã khai báo, kèm giải thích giới hạn thay thế theo ngữ cảnh.
- **TOEIC:** từ/cụm từ trong email, thông báo và tình huống công việc; ví dụ `submit an application`, `reschedule a meeting`, `travel reimbursement`. Ưu tiên hiểu nghĩa trong câu và phân biệt dạng từ.
- Một câu hỏi có thể có nhiều đáp án đúng về ngôn ngữ. Thẻ phải cung cấp đủ gợi ý, đáp án thay thế hoặc chuyển sang tự đánh giá; MVP không tự chấm câu tự do.

## 4. Phạm vi MVP — P0

### Hôm nay

- Số thẻ đến hạn, mục từ mới còn trong giới hạn, tiến độ buổi hiện tại.
- Nút bắt đầu/tiếp tục và lựa chọn buổi 5/10/15 phút. Hết thời gian cho phép dừng sau thẻ hiện tại.
- Khi còn nhiều thẻ quá hạn, gợi ý giảm từ mới; không âm thầm dời lịch hoặc giấu phần tồn.
- Phân biệt trạng thái chưa có từ, đã xong lượt đến hạn hiện tại và đang chờ thẻ học lại.

### Học và ôn

- Thẻ lật: tự trả lời trong đầu hoặc thành tiếng rồi mở đáp án.
- Gõ từ/cụm từ từ nghĩa tiếng Việt hoặc câu điền khuyết có sẵn. Mỗi thẻ có một kiểu kiểm tra ổn định.
- Bốn mức: **Quên / Nhớ khó / Nhớ được / Rất dễ**, kèm thời gian ôn tiếp dự kiến.
- Đáp án hiện nghĩa, loại từ, ví dụ, ghi chú và IPA nếu đã nhập. Không tự tạo IPA từ chính tả.
- Nút gợi ý hoặc xem sớm đáp án phải được ghi nhận; lượt đó dùng **Quên**, không tính là nhớ độc lập.
- Nghe từ/câu bằng giọng tiếng Anh mà trình duyệt cung cấp. Nếu thiếu giọng, hiển thị trạng thái rõ và tiếp tục học bằng chữ. MVP chưa có chấm phát âm.
- Phím tắt trên desktop; nút lớn, focus rõ và hỗ trợ giảm chuyển động. Chỉ nhận phím 1–4 khi đáp án đã mở và không đang nhập văn bản.
- Hoàn tác lượt đánh giá gần nhất và tiếp tục buổi sau khi tải lại trang.

### Thư viện từ vựng

- Tạo/sửa/xóa mục từ, bộ từ và tags; tìm kiếm theo từ hoặc nghĩa, lọc theo bộ/tag/trạng thái.
- Trường bắt buộc: từ/cụm từ, nghĩa cụ thể, bộ từ. Trường bổ sung: loại từ, IPA, câu ví dụ, đáp án thay thế, collocation/word family, ghi chú cách dùng, nguồn. Bộ từ có nhãn IELTS/TOEIC để lọc và chọn buổi học.
- Có xem trước thẻ. Điền khuyết được tạo bằng cách chọn chính xác đoạn cần ẩn trong câu, không đoán bằng thao tác thay chuỗi toàn cục.
- Cảnh báo trùng theo từ + loại từ + nghĩa đã chuẩn hóa; cho phép giữ các nghĩa khác nhau.
- Đánh dấu từ khó hoặc tạm ngưng. Đổi nội dung đáp án chính phải có lựa chọn giữ hoặc đặt lại lịch cho thẻ liên quan.
- Dự kiến 60 mục từ/cụm từ tự soạn trong 6 bộ nhỏ, mỗi bộ 10 mục: IELTS — Education, Environment, Health; TOEIC — Office & Meetings, Travel, Recruitment. Có nhãn mẫu, xem trước rồi chọn thêm vào sổ thật; không nạp bắt buộc.
- Bộ mẫu không được gắn nhãn trình độ chuẩn hóa hoặc “đủ IELTS/TOEIC” khi chưa được thẩm định.

### Tiến độ

- Hoạt động 7/30 ngày, số mục từ đã bắt đầu học, thẻ đến hạn, danh sách hay quên; có bộ lọc IELTS/TOEIC.
- Tách số mục từ duy nhất và số thẻ; một từ có hai kiểu hỏi vẫn là một mục từ.
- Tỷ lệ nhớ khi ôn = số lượt đánh giá Hard/Good/Easy chia tổng lượt ôn hợp lệ. Chỉ lấy lượt ôn định kỳ đầu tiên của mỗi thẻ trong ngày; loại xem mẫu, luyện thêm và lượt học/học lại.
- Hiện số mẫu và khoảng ngày cùng tỷ lệ; nếu chưa có dữ liệu thì để trống có giải thích. Tự đánh giá và gõ đáp án có nhãn phân biệt.
- Chuỗi ngày học chỉ là động viên; không tuyên bố “đã thuộc vĩnh viễn” từ số lượt xem.

### Dữ liệu và cài đặt

- IndexedDB cho mục từ, thẻ, lịch sử ôn và tiến độ buổi học; thiết lập có phiên bản dữ liệu.
- Sao lưu/khôi phục JSON toàn bộ dữ liệu. Kiểm tra file và xem tóm tắt trước khi thay thế; đề nghị tải backup hiện tại trước thao tác.
- Import CSV/TSV với preview, mapping cột, báo lỗi từng dòng và lựa chọn bỏ qua/giữ trùng. Lần nhập đầu chỉ tạo mục từ và thẻ mới, không suy diễn lịch sử ôn.
- Xuất CSV từ vựng; ghi rõ JSON mới giữ đầy đủ lịch ôn. CSV không được quảng cáo là tương thích nguyên vẹn với Anki.
- Đổi giới hạn từ mới, thời lượng buổi học và lựa chọn giọng đọc. Mục tiêu nhớ của scheduler mặc định 0,90; chỉnh nâng cao để sau MVP.

## 5. Quy tắc học và lập lịch

- Dùng FSRS qua `ts-fsrs`, bắt đầu bằng tham số mặc định của model đã chọn. Mục tiêu 0,90 là đầu vào dự đoán, không phải bảo đảm người học nhớ 90% từ. Chưa huấn luyện tham số cá nhân trong MVP. [Nguồn Anki](https://docs.ankiweb.net/manual/deck-options).
- **Quên** = không nhớ hoặc trả lời sai. **Nhớ khó** = nhớ đúng nhưng khó khăn. **Nhớ được** = nhớ đúng bình thường. **Rất dễ** = nhớ đúng nhanh và chắc. Quên không được ghi thành Nhớ khó.
- Khi gõ, chỉ chuẩn hóa hoa/thường, khoảng trắng và một số dạng dấu nháy. Đối chiếu đáp án chính và các đáp án thay thế đã duyệt; không dùng so khớp gần đúng để tự nhận lỗi chính tả là đúng.
- Gõ sai hoặc dùng gợi ý: sau khi xem đáp án, lưu Again. Gõ đúng: người học chọn Hard/Good/Easy; đây vẫn là đánh giá mức độ nhớ, không suy ra hoàn toàn từ tốc độ gõ.
- Xem thẻ hoặc nghe đáp án không tự đổi lịch. Chỉ một lượt đánh giá đã được lưu thành công mới cập nhật trạng thái và lịch sử.
- Thẻ học/học lại đang đến hạn → thẻ ôn định kỳ đến hạn → thẻ mới. Trong mỗi nhóm ưu tiên thời điểm đến hạn sớm hơn; tái tính hàng đợi khi quay lại app.
- Mặc định tối đa 5 mục từ mới/ngày, đếm theo mục từ bắt đầu học lần đầu. Thêm một kiểu hỏi cho từ cũ vẫn phải đi qua giới hạn thẻ mới để tránh tăng đột ngột lượng học; giới hạn thẻ mới ban đầu là 5/ngày.
- Tạm hoãn thẻ cùng mục từ còn lại tới ngày sau nếu mục đó đã xuất hiện hôm nay, tránh lộ đáp án giữa các kiểu hỏi. Đây là chính sách hàng đợi, không sửa ngày đến hạn của scheduler; UI hiển thị riêng số thẻ đang tạm hoãn.
- Thẻ cần học lại sau vài phút phải chờ đến hạn; có thể học thẻ khác hoặc kết thúc buổi và thấy giờ quay lại. Không ép lặp tức thì để làm đẹp kết quả.
- Chế độ **Luyện thêm** có nhãn riêng, không thay đổi lịch FSRS hoặc cộng vào tỷ lệ nhớ định kỳ.
- Gợi ý xem lại cách viết thẻ nếu cùng một thẻ bị Quên ở ít nhất 3 ngày trong cửa sổ 7 ngày gần nhất; cho sửa/tạm ngưng, không tự xóa.
- Lưu timestamp bằng UTC; nhóm ngày hoạt động theo múi giờ sổ học, mặc định `Asia/Bangkok`. Qua ngày không đặt lại lịch ôn; thẻ quá hạn vẫn giữ nguyên và còn trong hàng đợi.
- Hoàn tác phải phục hồi trạng thái thẻ, lịch sử và bộ đếm cùng một transaction. Lưu thất bại thì giữ thẻ hiện tại và cho thử lại; không báo đã lưu.
- Chỉ một tab được phép ghi tiến độ trong cùng thời điểm; tab khác nhận thông báo để tránh ghi đè. Mọi lượt ôn có ID duy nhất để chống lưu lặp do bấm nhanh.

## 6. Giao diện đề xuất

Năm mục điều hướng: **Hôm nay · Học · Thư viện · Tiến độ · Cài đặt**. Desktop dùng thanh bên, mobile dùng thanh dưới; màn ôn ưu tiên thẻ ở giữa và tối giản điều hướng phụ.

Hướng hình ảnh: nền kem nhạt, chữ xanh đậm, điểm nhấn tím dịu; thẻ lớn, nhiều khoảng trắng, ví dụ dễ đọc. Dùng font hệ thống và icon SVG lưu trong project. Màu đánh giá luôn đi kèm nhãn chữ.

Luồng thêm từ ngắn: nhập từ và nghĩa → chọn bộ → lưu. Các trường ví dụ/IPA/ghi chú mở rộng theo nhu cầu. Có lời nhắc thêm ví dụ cho từ trừu tượng hoặc nhiều nghĩa.

Giới hạn 10 phút là mục tiêu buổi học. Khi còn thẻ quá hạn, màn kết thúc vẫn hiện số tồn và nút tiếp tục.

## 7. Kiến trúc kỹ thuật

- Project riêng; tham khảo cách tổ chức của Ví Nhẹ và các phần tiện ích phù hợp.
- TypeScript + HTML/CSS, Vite để đóng gói, không cần framework giao diện cho phạm vi này. IndexedDB qua API trình duyệt; mô-đun lưu trữ tách khỏi UI.
- Node.js 24+ cho phát triển. Máy hiện có `v24.19.0`. Đã xác nhận tích hợp browser và khóa `ts-fsrs@6.0.1`, model `FSRS-7`. [Nguồn thư viện](https://github.com/open-spaced-repetition/ts-fsrs).
- Chỉ dùng scheduler; optimizer là hạng mục sau. Giữ giấy phép phụ thuộc, lockfile và toàn bộ tài nguyên runtime trong bản build; không tải JavaScript từ CDN khi học.
- Lệnh mục tiêu sau triển khai: `npm ci`, `npm run build`, `npm start`, `npm test`, `npm run check`. `start.cmd` khởi động bản build tại `http://127.0.0.1:4174`; server chỉ bind loopback.
- Sau cài đặt/build, lõi học không cần Internet nhưng vẫn cần server cục bộ đang chạy. Giọng đọc có thể phụ thuộc hệ điều hành hoặc mạng; chỉ ưu tiên giọng cục bộ nếu có. Chạy offline như PWA để ở P1.
- Giữ địa chỉ/cổng cố định vì IndexedDB gắn với origin. `localhost`, `127.0.0.1` hoặc cổng khác có thể tạo kho dữ liệu khác.

Cấu trúc dự kiến:

```text
nho-tu/
  docs/
    2026-12-14-product-plan.md
    2026-12-18-android-plan.md
  README.md
  package.json
  package-lock.json
  index.html
  src/
    app.ts
    styles.css
    core/vocabulary.ts
    core/scheduler.ts
    core/queue.ts
    core/progress.ts
    data/storage.ts
    data/import-export.ts
    data/starter-decks.ts
    ui/
  tests/
  server.mjs
  start.cmd
```

Mô hình dữ liệu:

| Thực thể | Nội dung chính |
| --- | --- |
| VocabularyItem | ID, bộ, từ/cụm từ, nghĩa, loại từ, IPA, ví dụ, tags, ghi chú, nguồn, phiên bản nội dung |
| StudyCard | ID, vocabularyId, kiểu hỏi, đáp án hợp lệ, vùng điền khuyết, trạng thái FSRS và ngày đến hạn |
| ReviewEvent | ID, cardId, thời điểm, rating, chế độ học, có gợi ý hay không, trạng thái trước/sau, thời gian trả lời |
| StudySession | ID, hàng đợi có thể phục hồi, thẻ hiện tại, thời điểm bắt đầu, bộ đếm, mục tiêu buổi |
| Settings | schemaVersion, múi giờ, giới hạn mới, giọng đọc, phiên bản thư viện/model và cấu hình scheduler |

Giữ trạng thái scheduler đầy đủ theo model đang dùng; chưa chốt một schema tối giản dễ mất trường khi nâng phiên bản. Backup có version, bước migration và kiểm tra tham chiếu ID. Xóa mục từ phải xử lý thẻ/lịch sử liên quan trong một transaction có xác nhận; thống kê phải cập nhật theo dữ liệu còn lại.

## 8. Các bước triển khai và nghiệm thu

| Bước | Việc thực hiện | Kết quả cần đạt |
| --- | --- | --- |
| 0. Thử lõi | Tạo skeleton; khóa thư viện/model; thử scheduler trong browser, đóng gói và IndexedDB | Một thẻ có đủ 4 kết quả, lưu/tải lại được; bản build chạy khi ngắt mạng ngoài |
| 1. Sổ từ | CRUD bộ/từ/thẻ, thẻ mẫu tùy chọn, tìm kiếm, chống trùng, xem trước | Tự tạo và sửa một bộ từ, tải lại trang không mất dữ liệu |
| 2. Buổi học | Hàng đợi, lật/gõ, phản hồi, FSRS, undo, resume, nghe | Hoàn tất buổi học với cả đúng/sai; đến hạn và lịch sử được lưu nhất quán |
| 3. Học đều | Hôm nay, giới hạn từ mới, từ khó, tiến độ 7/30 ngày | Thống kê đối chiếu được với lịch sử; dữ liệu trống không tạo số giả |
| 4. Dữ liệu | Import CSV/TSV, backup/restore JSON, migration và xử lý lỗi | Xuất rồi khôi phục giữ nguyên từ, thẻ, lịch và lịch sử; file sai không làm hỏng sổ |
| 5. Hoàn thiện | Responsive, bàn phím, lỗi storage, nhiều tab, README/start.cmd | Chạy được qua hướng dẫn; xác minh desktop/mobile và hoàn thành checklist dưới đây |

Ước lượng lập kế hoạch: khoảng **5–8 ngày công** cho một lập trình viên với phạm vi P0, gồm kiểm tra và sửa lỗi. Đây là dự toán, không phải lịch giao đã cam kết. Bước 0 dùng để xác nhận chi phí tích hợp trước khi điều chỉnh dự toán. Không tự thay FSRS bằng thuật toán khác khi gặp lỗi tích hợp.

### Kiểm tra bắt buộc

- Unit test cho quy tắc hàng đợi, đánh giá, giới hạn từ/thẻ mới, thẻ cùng mục từ, ngày/múi giờ và tính thống kê.
- Kiểm thử adapter FSRS bằng thời gian cố định: 4 rating, các trường hợp learning/relearning/review, thẻ trễ hạn, serialization và undo; đối chiếu API thư viện, không tự viết lại công thức để kiểm tra chính nó.
- Integration test cho transaction lưu lượt ôn, bấm lặp, reload giữa buổi, khóa nhiều tab và lỗi/quota storage.
- Import thử file có BOM, Unicode tiếng Việt, ô có dấu phẩy/xuống dòng, thiếu cột, dòng trùng, ID tham chiếu sai và backup khác phiên bản. Nội dung nhập được hiển thị như dữ liệu, không thực thi HTML.
- Browser smoke/E2E cho luồng tạo từ → học đúng/sai → reload → undo → xuất/khôi phục. Kiểm tra viewport desktop và mobile khoảng 390px, tab focus, phím tắt và giọng đọc không khả dụng.
- Kiểm tra dữ liệu rỗng, tất cả thẻ tạm ngưng, còn thẻ chờ học lại, qua nửa đêm và ngừng học nhiều ngày.
- Kiểm tra server chỉ phục vụ file app, HTTP/MIME đúng và không đọc vượt thư mục phục vụ. Kiểm tra bản build không cần CDN hay API ngoài cho lõi học.

MVP được coi là bàn giao khi người dùng có thể tự thêm từ, học liên tục nhiều buổi, tin cậy lịch ôn và phục hồi dữ liệu từ backup. Kết quả chạy thực tế phải được cập nhật vào phần trạng thái; các test tự động không thay thế kiểm tra giao diện.

## 9. Đánh giá hiệu quả sau khi có bản chạy

Thử dùng cá nhân trong 2 tuần với lượng từ mới nhỏ, ghi nhận thời gian mỗi buổi, lượng thẻ còn tồn và tỷ lệ nhớ khi ôn có đủ số mẫu. Mục tiêu kiểm chứng: buổi học có dễ duy trì, từ khó có giảm và người dùng có tự nhớ ra từ trong câu hay không.

Mỗi tuần chọn một nhóm đã học để thử nhớ trong câu mới mà chưa xem trước đáp án; kết quả ghi riêng, không cộng vào lịch FSRS hay coi là chứng minh tăng trình độ tổng thể. Dữ liệu ban đầu dùng để điều chỉnh tải học, chất lượng câu hỏi và cách phản hồi.

## 10. Roadmap sau MVP

- **P1 — dùng thường xuyên:** PWA/offline có version cache, nhắc ôn trong giới hạn trình duyệt, ảnh/âm thanh tự thêm, chế độ nghe rồi gõ với lịch riêng; mở rộng bộ từ IELTS/TOEIC, thiết lập ngày thi và kế hoạch tải học phù hợp.
- **P2 — cá nhân hóa:** lưu từ từ đoạn văn và giữ nguồn, so sánh các cặp dễ nhầm, mẫu câu cá nhân, nhập/xuất Anki qua định dạng được kiểm chứng; tối ưu tham số FSRS khi đủ dữ liệu và có đánh giá phù hợp.
- **P3 — dịch vụ tùy chọn:** AI gợi ý nghĩa/ví dụ để người dùng duyệt, phản hồi câu tự viết, đồng bộ có tài khoản và xử lý xung đột. Tính năng có chi phí/API phải công khai trước khi bật.

Chưa nằm trong P0: kho thẻ cộng đồng, bảng xếp hạng, chat AI, đánh giá phát âm tự động, OCR, ứng dụng native và đồng bộ cloud.

## 11. Giới hạn và trạng thái

- Dữ liệu trình duyệt chưa mã hóa và có thể mất khi dọn profile; cần backup. Không có đồng bộ tự động.
- Web app responsive chỉ bảo đảm bố cục trên màn hình nhỏ. Dùng trên điện thoại cần phương án phục vụ/cài đặt và chuyển dữ liệu ở giai đoạn tiếp theo.
- Kiểm tra gõ dựa vào đáp án đã khai báo; chưa đánh giá đúng/sai cho câu tự do hoặc mọi từ đồng nghĩa. Ngữ cảnh và đáp án thay thế cần được soạn rõ.
- Đây là công cụ hỗ trợ từ vựng cho IELTS/TOEIC, chưa phải hệ luyện đề hoặc chấm band/điểm. Nội dung mẫu tự soạn, không phải đề hay danh sách từ chính thức; chưa có audio hội thoại hoặc đề nghe chuẩn hóa.
- Hiệu quả học còn phụ thuộc nội dung thẻ, đánh giá trung thực và thói quen ôn. Các nguồn tham khảo không phải bảo chứng hiệu quả của app chưa được thử nghiệm.
- **Đã hoàn thành P0:** app TypeScript/Vite, FSRS-7 qua `ts-fsrs@6.0.1`, 60 mục từ mẫu tùy chọn, CRUD bộ/từ/thẻ và nhãn, thẻ lật/gõ/điền khuyết, đánh giá có kiểm tra đáp án, lịch ôn/undo/resume, IndexedDB transaction và chống ghi đè, Web Locks cho tab chỉ đọc, thống kê, CSV/TSV import có mapping và báo lỗi, JSON backup/restore, xuất CSV, giọng đọc với thông báo khi không khả dụng, responsive, README và start.cmd.
- **Quyết định khi thực hiện:** khóa các dependency bằng phiên bản cụ thể và lockfile; lưu snapshot có revision trong một transaction IndexedDB để trạng thái thẻ, lượt ôn, undo và buổi học nhất quán. `due` là trường chuẩn hóa của adapter; giữ đầy đủ state FSRS-7, gồm `dueAt`, `stabilityFast` và các trường khác. Mỗi lần hỏi có attempt ID riêng, không tái sử dụng ID khi xóa lịch sử. Chưa cần framework UI.
- **Kiểm tra tự động:** xem kết quả cập nhật tại mục xác minh bên dưới. Các test browser chạy trên profile tạm, không thay đổi sổ thật.
- **Đã kiểm tra trực quan:** ảnh desktop 1280px và mobile 390px tại `artifacts/`; màn học và thư viện không tràn ngang ở 390px. Bộ kiểm tra browser xác minh chạy sau khi ngắt kết nối mạng ở runtime; không có request dịch vụ ngoài trong luồng học được thử.
- **Giới hạn còn lại:** chưa thử trên điện thoại thật hoặc các trình duyệt khác Chrome; chưa kiểm chứng chất lượng âm thanh của mọi giọng hệ điều hành. Chỉ hỗ trợ backup schema 1 và scheduler hiện tại, từ chối bản khác thay vì tự chuyển đổi không kiểm chứng. Snapshot phù hợp sổ cá nhân; chưa benchmark bộ từ hoặc lịch sử quy mô lớn. P1–P3 và thử nghiệm học cá nhân 2 tuần chưa thực hiện.

## 12. Xác minh bản bàn giao

Lệnh chạy: `npm start` hoặc `start.cmd`, mở `http://127.0.0.1:4174`. Đã cài dependency và tạo `dist/` tại workspace. Source mới tải về cần `npm ci` và `npm run build`.

- `npm test`: **21/21 đạt**, gồm FSRS đối chiếu thư viện, hàng đợi, ngày/múi giờ, giới hạn mới, thẻ cùng từ, đánh giá, undo, luyện thêm, thống kê, chỉnh/xóa thẻ, import/backup và transaction IndexedDB (kể cả quota và hai ghi đồng thời).
- `npm run check`: **đạt**, TypeScript và cú pháp server.
- `npm run build`: **đạt**, tài nguyên và giấy phép runtime đóng gói tại `dist/`.
- `npm run test:e2e`: **6/6 đạt** trên Chrome headless, desktop 1280px và viewport mobile 390px. Các luồng gồm tạo/sửa bộ/thẻ, chọn vùng điền khuyết, học đúng/sai, reload/undo, export/restore, CSV mapping và dòng lỗi, backup không hợp lệ, nhiều tab, cài đặt, phím tắt, luyện thêm, thiếu giọng đọc, tiến độ, tài nguyên HTTP/MIME, đường dẫn riêng tư và từ chối POST. Luồng học được kiểm tra không có request dịch vụ ngoài; sau khi tải trang vẫn thao tác được khi browser ngắt mạng.

Ảnh xác minh: `artifacts/home-desktop.png`, `artifacts/study-desktop.png`, `artifacts/library-mobile.png`, `artifacts/study-mobile.png`, `artifacts/progress-desktop.png`.

Không đưa dữ liệu demo vào sổ thật; app bắt đầu rỗng, người dùng chọn bộ mẫu sau khi xem trước. README ghi rõ cách chạy, backup, giới hạn giọng đọc, origin/cổng và các tính năng chưa thuộc P0.

## 13. Bổ sung bản Windows theo yêu cầu

Ngày thực hiện: 14/12/2026. Đóng gói giao diện và lõi hiện có thành ứng dụng Windows x64 bằng Electron `45.7.0`, electron-builder `26.18.0`.

- Cửa sổ riêng, icon nhiều kích thước, menu tiếng Việt, chế độ một phiên app; không cần Node.js hoặc server localhost khi dùng bản phát hành.
- Giao thức nội bộ `nho-tu://app` đăng ký standard/secure để IndexedDB, fetch module và Web Locks hoạt động với origin ổn định. Renderer sandbox, context isolation, không Node integration, không preload hoặc IPC cấp quyền hệ thống. Kiểm soát đường dẫn tài nguyên, điều hướng và popup.
- Kho dữ liệu riêng tại `%APPDATA%\NhoTu`. Chuyển sổ web bằng JSON qua luồng khôi phục có xác nhận. Bản portable và bản cài dùng cùng sổ trên cùng tài khoản Windows. Bộ cài cấu hình giữ dữ liệu khi gỡ app.
- Bộ cài NSIS cho tài khoản hiện tại và bản portable trong `release/`. File chưa ký số; chưa có auto-update hoặc Microsoft Store.
- Đã xác minh executable đã đóng gói: khởi động, học/lưu FSRS, đóng/mở lại, undo, native download, native file chooser/restore và chặn popup. **23 unit/integration tests và 6 nhóm kiểm tra executable đều đạt**. Báo cáo/ảnh tại `artifacts/windows/`.
- Đã build thành công **`NhoTu-Setup-1.0.0-x64.exe`** (121.577.116 byte) và **`NhoTu-Portable-1.0.0-x64.exe`** (110.622.897 byte). Chính file portable cũng được mở hai lần để xác minh khởi động và giữ dữ liệu. SHA-256 và build manifest có trong `release/`.
- Chưa chạy trình cài vào Programs/Start Menu của người dùng; chưa thử máy Windows khác hoặc ARM. Hướng dẫn và kết quả đóng gói cụ thể tại `WINDOWS.md`.
