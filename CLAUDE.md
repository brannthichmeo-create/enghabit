# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Trạng thái dự án

Đã scaffold xong nền tảng: `shared` (enum, Zod schema, SM-2, streak, phần thưởng — có test), `be` (Express + Prisma + đầy đủ module auth/goals/habits/topics/library/study/statistics/notifications/rewards/leaderboard/admin, cron nhắc nhở + cron vật phẩm giữ chuỗi), `fe` (React + Vite + Tailwind, auth + dashboard thống kê). `mobile` chưa scaffold.

Các feature FE còn lại (habits, goals, admin) đã có sẵn API backend và khuôn mẫu ở `fe/src/features/auth` + `fe/src/features/statistics` để làm theo.

## Tổng quan hệ thống

**ENG//HABIT** (English Learning Habit Building Application) — ứng dụng hỗ trợ xây dựng và duy trì thói quen học tiếng Anh. Vấn đề cốt lõi cần giải quyết: người học thường không thiếu tài liệu mà thiếu cơ chế duy trì thói quen học đều đặn. Hệ thống kết hợp: **học tiếng Anh (từ vựng, quiz) + quản lý mục tiêu/thói quen + theo dõi tiến độ (streak, thống kê)**.

### Chức năng cho người học
- Tạo tài khoản, quản lý thông tin cá nhân; trang cá nhân bố cục kiểu Zalo (ảnh bìa 3:1 + avatar đè mép dưới). Ảnh bìa ở bảng riêng `user_covers`, **không** nhúng vào `/auth/me` như avatar — tải qua endpoint có token (`/auth/me/cover`, `/friends/users/:publicId/cover` cùng điều kiện xem với hồ sơ), logic ở `auth/profile-cover.ts`
- Thiết lập mục tiêu học (số từ, lượt ôn, phiên học theo ngày/tuần hoặc cộng dồn tới hạn kèm dự báo ngày đạt; streak N ngày), tạm dừng và kết thúc mục tiêu
- Tạo và quản lý thói quen học tập (hằng ngày, N lần/tuần, theo thứ), có lượng mỗi lần và mức tối thiểu cho ngày bận; thói quen tự tích (việc ngoài app) hoặc tự động hoàn thành khi học trong app; gắn thói quen vào mục tiêu
- Ghi danh sách việc cần làm trong ngày (`/todos`), đánh dấu xong ngay trên thanh trên cùng mà không rời màn hình đang mở
- Khám phá bộ thẻ công khai, tự tạo bộ thẻ riêng tư/công khai, chia sẻ và báo cáo vi phạm (`/library`)
- Học một bộ thẻ bằng flashcard hoặc trắc nghiệm (`/learn`), ôn thẻ tới hạn/quá hạn/yếu theo SM-2 (`/review`), chơi **Nối từ** có giới hạn giờ (`/review/match`)
- Xem chuỗi ngày học liên tiếp (streak), tỷ lệ hoàn thành thói quen, thống kê theo ngày/tuần/tháng
- Điểm danh mỗi ngày nhận xu, làm ba nhiệm vụ ngày, mua vật phẩm giữ chuỗi để không mất streak khi lỡ nghỉ một hôm
- Dùng xu mua vật phẩm trang trí trong cửa hàng (`/shop`), xem số dư và lịch sử thu chi trong ví (`/wallet`), giữ vật phẩm đã thích và đã mua trong kho (`/inventory`) rồi chọn một vật phẩm mỗi loại để hiển thị
- Xem bảng xếp hạng theo tuần/tháng/toàn thời gian, biết mình đứng thứ mấy trong số người học
- Lập nhóm lớp, đăng bài nội bộ, nhắc nhau bằng `@`, dùng chung kho tài liệu của nhóm và học các bộ thẻ trưởng nhóm chia sẻ
- Nhắn tin thời gian thực với bạn bè đã kết bạn (`/chat`), gửi kèm ảnh và tệp, thả cảm xúc, thu hồi tin, thấy "đang soạn tin", "Đã xem" và ai đang trực tuyến
- Hỏi **Trợ lý AI** (`/assistant` và khung chat nổi): giải đáp tiếng Anh, hướng dẫn dùng app, phân tích tiến độ thật của chính mình
- Nhận thông báo nhắc nhở học hàng ngày (theo giờ local, timezone riêng mỗi user), cảnh báo chuỗi sắp đứt, chúc mừng đạt mục tiêu — xem trong chuông thông báo và trang `/notifications`

### Thư viện, Học và Ôn tập (module `library` + `study`)

Đặc tả đầy đủ và mọi quyết định đã chốt: **`docs/ke-hoach-hoc-on-flashcard.md`** — đọc
trước khi sửa. Thay cho module `lessons` (gỡ 12/09/2026) và màn `/flashcards` cũ.

- **Bộ thẻ = `Topic`, thẻ = `Vocabulary`.** Không có bảng StudySet/Flashcard riêng.
  `ownerId` null là bộ "Hệ thống" do quản trị viên soạn ở `/admin/content`; có giá trị là
  bộ người học tự tạo. `createdById` KHÔNG dùng để hiển thị tác giả.
- **Quyền truy cập nằm ở MỘT chỗ: `be/src/modules/library/library.access.ts`.** Mọi truy
  vấn bộ thẻ, thẻ, tiến độ, lịch sử của người học phải lọc qua `readableSetWhere` ngay
  trong câu truy vấn. Người không có quyền nhận **404**, không nhận 403.
- **Một thẻ, một trạng thái nhớ (`UserVocabProgress`).** Học và Ôn tập cùng gọi
  `reviewCard()` của `shared/srs`. Lịch ôn tính theo NGÀY (`nextReviewDate` kiểu `DATE`),
  không có mốc phút. Nhóm Yếu và các ngưỡng nằm ở `shared/src/study/study.ts`.
- **Đáp án không rời server trước khi trả lời.** Đề phát kèm mã câu hỏi mã hoá AES-GCM
  (`study/question-token.ts`) — chỉ ký là KHÔNG ĐỦ vì base64 đọc được. Mỗi câu chấm và ghi
  ngay; `card_reviews.@@unique([userId, attemptKey])` chặn bấm hai lần.
- **`ActivityLog` mỗi thẻ một dòng:** thẻ chưa từng học ghi `VOCAB_LEARNED`, thẻ đã có lịch
  ghi `FLASHCARD_REVIEWED`. Kết thúc phiên Học ghi thêm một `QUIZ_COMPLETED` với
  `dedupeKey = SESSION:<sessionKey>` — đây là nguồn của mục tiêu `LESSONS_PER_WEEK` (nay
  hiển thị "Số phiên học mỗi tuần"). Không đổi tên enum: `activity_logs` còn dữ liệu cũ.
- **Cram Mode không ghi gì cả** — không SRS, không `card_reviews`, không `ActivityLog`.
  Ghi vào là cày được XP và streak vô hạn.
- **Trò chơi Nối từ (`/review/match`) cũng không ghi gì cả**, cùng lý do. Vì thế nó là
  ngoại lệ của "đáp án không rời server": `GET /study/match` trả cả từ lẫn nghĩa và client
  tự chấm — không có gì để gian lận. Thêm ghi XP/SRS cho trò chơi thì phải chuyển chấm
  về server trước. Một lượt không có hai cặp trùng từ/nghĩa (`pickMatchPairs`), vì chấm
  theo id. Luật điểm ở `shared/study/match-game.ts`; đặc tả mục 4.7 của tài liệu trên.
- **Chỉ Trắc nghiệm được chấm điểm.** Flashcard là người học tự báo nhớ/quên: `is_correct`
  của dòng Flashcard nghĩa là "nhớ", không phải "đúng". Mọi số đúng/sai/độ chính xác lọc
  `QUIZ_ONLY` (`mode = MULTIPLE_CHOICE`); màn kết quả phiên Flashcard chỉ hiện đã nhớ / chưa
  nhớ / tỉ lệ nhớ.
- **`card_reviews` chỉ phục vụ lịch sử và độ chính xác.** Streak, XP, thống kê ngày vẫn
  đọc `ActivityLog` — đếm hoạt động từ `card_reviews` là tạo nguồn số liệu thứ hai.
- **Kiểm duyệt như nhóm lớp:** người học báo cáo bộ công khai, quản trị viên chặn (bắt buộc
  lý do) hoặc bỏ qua ở `/admin/study-sets`. Không có xoá bộ thẻ phía quản trị. Bộ "Hệ
  thống" không nhận báo cáo và không bị chặn. Chống báo cáo trùng bằng unique `pendingKey`.
- **Mỗi bộ trong danh sách mang `previewWords` (3 từ đầu) và `learnedCount`** (số thẻ người xem
  đã có lịch ôn) để vẽ ảnh xem trước và nhãn tiến độ trên thẻ. `learnedCount` đếm bằng MỘT
  `groupBy` cho cả trang (`learnedCountBySet`), không truy vấn theo từng bộ. Bộ lọc
  `progress` (`NEW`/`LEARNING`/`DONE`) của tab Khám phá chạy ở BE, tab Của tôi lọc tại chỗ —
  cả hai cùng nghĩa "đã học = có dòng `user_vocab_progress`". Thẻ hiện ba mức Chưa học /
  Đang học / Đã học bằng nhãn một dòng (`whitespace-nowrap`), số thẻ đã học nằm trong `title`.
- **Ảnh bìa bộ thẻ** (`study_set_covers`, blob riêng như `user_avatars`) do TÁC GIẢ tải lên:
  chủ bộ ở `/library/sets/:id/cover`, quản trị viên với bộ "Hệ thống" ở
  `/admin/topics/:id/cover` (ghi nhật ký, chỉ ghi "có ảnh/không có ảnh"). Logic chung ở
  `library/library.cover.ts`. **Endpoint đọc ảnh CẦN token**, khác ảnh vật phẩm cửa hàng: bộ
  riêng tư cũng có ảnh bìa, mở công khai là ai đoán id cũng xem được. Vì vậy FE tải bằng
  `useAuthedImageSrc` (Blob → object URL), không gắn `coverUrl` thẳng vào `<img>`.
  Lưu **một ảnh gốc** (FE thu nhỏ cạnh dài ≤ 1280px, BE kiểm bằng `parseStudySetCoverDataUrl`,
  500KB, không SVG) cùng **hai vùng cắt độc lập** `detail_crop` (màn chi tiết, khung 3:1) và
  `card_crop` (thẻ ở danh sách, khung 5:2), tính theo % ảnh gốc và vẽ bằng CSS (`CoverImage`).
  Không lưu ảnh đã cắt — như vậy thì không chỉnh lại vùng cắt được. Tỉ lệ khung nằm ở
  `STUDY_SET_COVER_ASPECT` (shared) và `COVER_FRAME_CLASS` (FE); đổi một bên phải đổi bên kia.
  `res.send` blob phải bọc `Buffer.from`: Prisma 6 trả `Uint8Array` và Express gửi nó thành JSON.
  Bộ "Hệ thống" chưa có ảnh thì vẽ **bìa mặc định** `SystemSetCoverArt` (logo mèo trên nền
  chuyển sắc `brand-soft → accent-soft`) ở cả thẻ danh sách lẫn màn chi tiết — vẽ bằng token
  CSS, không lưu thành ảnh, để màu tự đổi theo theme người xem đang dùng. Bộ người học chưa
  có ảnh vẫn dùng ảnh xem trước dựng từ chữ.
- Cờ tính năng giữ khoá cũ để không mất trạng thái đã lưu: `VOCABULARY` = Thư viện,
  `FLASHCARDS` = Ôn tập, thêm `LEARN` = Học. `/study` kiểm tra cờ theo `source` trong service.

`NotificationType.MISTAKES_PENDING` vẫn còn trong enum nhưng **không ai sinh ra nữa**. Giữ
lại vì các thông báo CŨ đã gửi đang mang giá trị đó; bỏ khỏi enum là chúng không đọc được.

### Trợ lý AI (module `ai`)

Agent có công cụ, không phải chatbot trả lời soạn sẵn. Đặc tả và cấu hình đầy đủ ở
**`docs/tro-ly-ai.md`** — đọc trước khi sửa. Cờ `AI_ASSISTANT` (quản trị viên bật/tắt);
`LLM_PROVIDER=none` (mặc định) thì trợ lý trả 503 "chưa sẵn sàng", không làm sập server.

Năm quyết định bắt buộc giữ:

- **Danh tính chỉ đến từ access token.** Công cụ nhận `ctx.userId`; schema đối số luôn
  `.strict()` và không có trường id người dùng nào — `tool-registry.test.ts` soi điều này
  trên toàn bộ công cụ thật.
- **Công cụ gọi service có sẵn** của module tương ứng (đi qua đúng lớp kiểm quyền, vd
  `readableSetWhere`), gắn `requires` theo cờ tính năng. Không công cụ nào nhận SQL hay mã.
- **Số liệu do backend lấy sẵn** trước khi hỏi mô hình khi câu hỏi cần tiến độ
  (`plannedPrefetch`), và kết quả công cụ có trường `tomTat` tính sẵn — mô hình nhỏ hay tự
  đặt ra con số.
- **Kho tri thức là `be/knowledge/*.md`** (đã duyệt, đi theo git); bảng `ai_knowledge_chunks`
  chỉ là chỉ mục, đồng bộ lúc khởi động. Không nạp nội dung người dùng soạn vào đó.
- **Không ghi `ActivityLog`**, ghi nhớ dài hạn chỉ khi người học yêu cầu và xoá được ở
  `/assistant`. Câu trả lời hiển thị bằng `MarkdownMessage` — không `dangerouslySetInnerHTML`.

### Tin nhắn giữa bạn bè (module `chat`)

Màn **Trò chuyện** (`/chat`): nhắn tin 1-1 thời gian thực, giao diện kiểu Messenger. Đặc tả đầy đủ:
**`docs/ke-hoach-tin-nhan.md`** — đọc trước khi sửa. Năm quyết định bắt buộc giữ:

- **Gửi cần đang là bạn bè, đọc chỉ cần là thành viên cuộc.** Huỷ kết bạn không xoá lịch
  sử, chỉ khoá ô soạn tin. Quyền nằm ở MỘT chỗ: `resolveAccess` trong `chat.service.ts`;
  không có quyền thì 404, kể cả tải tệp.
- **Socket chỉ để ĐẨY, không để GHI.** Gửi tin đi qua REST (token, cờ, Zod, trần 5MB), ghi
  DB xong mới `emitToUser`. Chỉ "đang soạn tin" đi thẳng qua socket vì không ghi gì — vẫn
  phải kiểm dạng, cờ CHAT và còn là bạn. Lớp socket dùng chung ở `be/src/lib/realtime.ts`.
- **Không cột "tin cuối", không bảng đếm chưa đọc.** Hộp thư tính từ `chat_messages` mỗi lần
  đọc; chưa đọc = tin của người kia có id > `chat_members.last_read_message_id` (chỉ tăng).
  **Xoá cuộc trò chuyện chỉ xoá ở phía mình**: đặt `cleared_up_to_message_id` (chỉ tăng),
  không xoá dòng tin. Mọi lối đọc — hộp thư, trang tin, ảnh và tệp, tải tệp — lọc
  `id > cleared_up_to_message_id`. Nền khung chat (`chat_conversations.background`) là
  CHUNG cho hai người, lưu khoá `CHAT_BACKGROUNDS` chứ không lưu mã màu.
  **Ba thao tác trên một tin như Messenger:** cảm xúc (lưu KHOÁ `CHAT_REACTIONS`, không lưu
  emoji — collation coi nhiều emoji là bằng nhau), thu hồi (chỉ tin của mình, xoá THẬT nội
  dung, tệp, cảm xúc; dòng tin ở lại làm chỗ "đã thu hồi") và gỡ ở phía bạn (bảng
  `chat_message_hides`). Thêm lối đọc tin mới thì phải gắn `notHiddenBy(viewerId)`.
- **Không ghi `ActivityLog`, không tạo `notifications` cho từng tin.** Nhắn "hi" không phải
  học; tin nhắn có huy hiệu riêng trên sidebar.
- **FE nối socket MỘT lần ở `AppLayout` (`ChatRealtime`)** và sự kiện sửa thẳng vào cache
  `chatKeys` — hộp thư, khung chat, huy hiệu sidebar đọc chung cache, lọc trùng theo id
  (socket đẩy cả về tab người gửi). Socket xác thực bằng `auth` lúc bắt tay, kiểm thêm
  `status` dưới DB; khoá/xoá tài khoản gọi `disconnectUser`. Trạng thái trực tuyến nằm
  trong bộ nhớ tiến trình — chạy nhiều bản thì phải gắn Redis adapter.

### Nhóm lớp (mọi người dùng)

Không gian trao đổi nội bộ do chính người học lập ra, tách hẳn khỏi diễn đàn Cộng đồng.

- Ai cũng tạo được nhóm; người tạo là **trưởng nhóm** đầu tiên. Một nhóm có thể có nhiều
  trưởng nhóm (mô hình quản trị viên của nhóm Messenger), phong/hạ quyền lẫn nhau được.
- Nhóm **công khai** tìm được bằng tên; nhóm **riêng tư** chỉ vào được qua **mã 8 chữ số**
  duy nhất. Mã sinh bằng `randomInt` của `node:crypto`, không dùng `Math.random` — mã là
  thứ duy nhất bảo vệ nhóm riêng tư.
- Trưởng nhóm bật/tắt **phê duyệt thành viên**: bật thì người xin vào phải chờ duyệt, tắt
  thì vào thẳng. Duyệt hoặc từ chối đều sinh thông báo cho người xin.
- **Từ chối bắt buộc có lý do** (`rejectJoinRequestSchema`, cột `reject_reason`). Người xin
  vào đọc nó ở tab **Chờ duyệt** của `/groups` — tab này liệt kê yêu cầu đang chờ và bị từ
  chối, có nút Xem lý do và Yêu cầu lại; được duyệt thì nhóm tự sang tab Nhóm của tôi.
  Xin lại **xoá lý do cũ** cùng lúc trạng thái về PENDING. Yêu cầu PENDING hoặc REJECTED thì
  người xin tự **huỷ** được (`DELETE /groups/:id/join`), thẻ rời tab Chờ duyệt: xoá dòng có
  điều kiện trạng thái (không đụng APPROVED), để trưởng nhóm duyệt cùng lúc thì chỉ một bên thắng.
- **Tab của `/groups` nằm trên URL** (`?tab=pending`), không trong state: nút Quay lại ở
  trang nhóm dùng `navigate(-1)` và phải trả về đúng tab vừa đứng; thông báo bị từ chối
  cũng dẫn thẳng tới tab đó.
- **Mã nhóm chỉ hiện BÊN TRONG trang nhóm**, không hiện trên thẻ ở danh sách — mã là chìa
  khoá vào nhóm riêng tư.
- **Ảnh bìa nhóm** (`group_covers`, `groups/group.cover.ts`) do trưởng nhóm đổi/gỡ ở đầu trang
  nhóm, cũng là ảnh trên thẻ ở danh sách. Cùng luật và cùng component với ảnh bìa trang cá nhân
  (`shared/components/CoverBanner`, `PROFILE_COVER_*`). Endpoint ảnh CẦN token; xem được khi
  nhóm công khai, mình là thành viên, đã gửi yêu cầu, hoặc kèm đúng mã (`?code=`, chỉ lối tra
  mã gắn vào URL). Nhóm bị chặn thì `coverUrl` null, ảnh trả 404, không đổi được.

**Quản trị viên KHÔNG dùng khu nhóm của người học.** Route `/groups` bọc guard `Learner`,
sidebar quản trị không có mục đó. Quản trị viên có `/admin/groups` với đúng ba việc: xem
thông tin nhóm, gửi cảnh báo vi phạm tới toàn bộ thành viên, và chặn/mở chặn nhóm. Không
có "xoá nhóm" ở phía quản trị — chặn là biện pháp đảo ngược được, xoá thì mất dữ liệu.

**Chặn nhóm phải khoá đủ mọi lối, không chỉ giấu giao diện.** `isMember` trả false với
mọi người khi nhóm bị chặn, nên toàn bộ bài đăng, bình luận, thả tim và tệp đính kèm khoá
theo; ngoài ra chặn riêng: sửa thông tin nhóm, xin vào nhóm, và nhóm biến mất khỏi tìm
kiếm. Lý do chặn là **bắt buộc** và hiện nguyên văn cho thành viên khi họ mở nhóm — nên
viết cho người dùng cuối đọc, không phải ghi chú nội bộ.

Ba quy tắc bắt buộc giữ khi sửa module này:

- **Nhóm luôn còn ít nhất một trưởng nhóm.** `assertNotLastLeader` chặn mọi thao tác làm
  mất trưởng nhóm cuối (hạ quyền, rời nhóm, bị xoá). Mất hết trưởng nhóm thì không ai
  duyệt được yêu cầu và nhóm thành xác chết.
- **Bài đăng của nhóm không bao giờ lọt ra diễn đàn chung.** `Post.groupId` null là bài
  chung, có giá trị là bài nội bộ; `community.service` lọc `groupId: query.groupId ?? null`
  và kiểm tra tư cách thành viên ở **cả năm** lối vào: danh sách, chi tiết bài, bình luận,
  thả tim và **tải tệp đính kèm**. Thiếu một chỗ là rò rỉ nội dung nhóm riêng tư.
- **Bài của nhóm dùng lại module community**, không dựng bảng bài viết thứ hai — nhờ vậy
  tệp đính kèm, bình luận, thả tim chỉ có một bản triển khai. Khoá cache của FE
  (`communityKeys.list`) **bắt buộc chứa `groupId`**, thiếu là hai bảng tin dùng chung ô cache.

#### Đề cập, tài liệu và bộ thẻ trong nhóm

Nhóm có năm tab: Bảng tin, **Tài liệu nhóm**, **Flashcard**, Thành viên, Yêu cầu (và Cài
đặt cho trưởng nhóm). Bốn quyết định bắt buộc giữ:

- **Người được nhắc do BACKEND tách ra từ chính nội dung bài**, không nhận danh sách từ
  frontend — nhận là gọi thẳng API nhắc được cả người ngoài nhóm. Cả hai phía tách bằng
  cùng `matchMentions` của `shared/mention`, nên ô gợi ý và người thật sự nhận thông báo
  không bao giờ lệch. Nội dung vẫn là **văn bản thuần**: không lưu bảng liên kết
  "bài ↔ người được nhắc", `@all` là cả nhóm, gõ tên không có thật thì chỉ là chữ thường.
  Thông báo đề cập **không được làm hỏng việc đăng bài** — `notifyMentions` tự nuốt lỗi
  và chỉ ghi log, vì bài đã ghi vào DB trước đó rồi.
- **Tài liệu nhóm KHÔNG có bảng riêng và không có đường tải lên riêng.** Nó chính là
  `post_attachments` của các bài có `group_id`, xếp theo bài mới nhất; tải về vẫn đi qua
  `/community/attachments/:id` (endpoint đó đã kiểm tra tư cách thành viên). Dựng kho tệp
  thứ hai là hai chỗ kiểm định dạng, hai chỗ kiểm quyền, và tệp mất ngữ cảnh "ai đăng,
  trong bài nào".
- **Chia sẻ bộ thẻ KHÔNG nhân bản bộ thẻ.** `group_study_sets` chỉ là một dòng liên kết
  mở thêm quyền đọc; bộ vẫn là một dòng duy nhất trong `topics` do chủ sửa ở Thư viện.
  Nhân bản thì bản trong nhóm đứng yên trong khi bản gốc được sửa tiếp. Vì vậy quyền đọc
  phải gắn ở **đúng một chỗ** — nhánh thứ ba của `readableSetWhere` trong
  `library.access.ts`, có lọc cả nhóm bị chặn lẫn bộ bị chặn. Chỉ trưởng nhóm chia sẻ và
  gỡ, và chỉ chia sẻ được bộ **của chính mình** (kể cả riêng tư); trong nhóm bộ nào cũng
  mang nhãn "Nội bộ", còn ở Thư viện chế độ của nó giữ nguyên.
- **Gỡ chia sẻ không xoá tiến độ.** `user_vocab_progress` giữ nguyên để chia sẻ lại là
  học tiếp được — cùng nguyên tắc với việc chuyển một bộ về riêng tư.

### Chức năng cho quản trị viên

Quản trị viên **vận hành hệ thống, không phải người học**: đăng nhập bằng tài khoản
`ADMIN` sẽ vào thẳng `/admin`, không thấy màn hình học, streak hay XP (route guard
`Learner` trong `fe/src/routes/AppRoutes.tsx` đẩy admin về khu quản trị).

- **Tổng quan hệ thống** (`/admin`) — quy mô người dùng, người hoạt động 1/7/30 ngày, cơ cấu hoạt động, kho nội dung, tình trạng kết nối DB, uptime API
- **Quản lý tài khoản** (`/admin/users`) — tìm kiếm/lọc/sắp xếp (theo tên, **tên tài khoản** hoặc email), xem hồ sơ chi tiết, đổi vai trò, khoá–mở khoá, xoá
- **Quản lý yêu cầu** (`/admin/requests`) — duyệt hoặc từ chối (kèm lý do) yêu cầu cấp lại mật khẩu; tab Nhật ký ghi ai xử lý, lúc nào, vì sao
- **Lượt truy cập** (`/admin/access`) — nhật ký đăng nhập (cả lần thất bại), lượt truy cập theo ngày, phiên đang mở
- **Nội dung học tập** (`/admin/content`, chi tiết `/admin/content/:id`) — bộ thẻ "Hệ thống": hiển thị y như Thư viện của người học, tạo/sửa/xoá bộ và thẻ. Bộ "Hệ thống" **luôn công khai** (backend ghi `PUBLIC` tường minh lúc tạo, biểu mẫu không có lựa chọn chế độ) và là CÙNG dòng `topics` người học đọc ở tab Khám phá — sửa ở đây là bên đó đổi ngay, không có bản sao nào để đồng bộ. Biểu mẫu bộ thẻ và thẻ dùng chung với Thư viện (`StudySetFormDialog`, `CardFormView` — chỉ phần hiển thị, mỗi phía tự nối API của mình). Không sửa được bộ người học tự tạo
- **Kiểm duyệt bộ thẻ** (`/admin/study-sets`) — xem báo cáo vi phạm, chặn/mở chặn bộ thẻ công khai, bỏ qua báo cáo
- **Quản lý cửa hàng** (`/admin/shop`) — CRUD loại vật phẩm và vật phẩm bán bằng xu; không xoá được vật phẩm đã có người mua
- **Quản lý tính năng** (`/admin/features`) — bật/tắt từng tính năng của người học
- **Nhật ký thao tác** — KHÔNG phải một màn riêng: mỗi màn quản lý có tab **Nhật ký** (`?tab=log`, `AdminLogTabs`) chỉ hiện thao tác trên đúng loại đối tượng của màn đó — Tài khoản (`USER`), Nội dung học tập (`TOPIC`, `VOCABULARY`), Gửi thông báo (`ANNOUNCEMENT`), Quản lý tính năng (`FEATURE`), Quản lý nhóm (`GROUP`), Kiểm duyệt bộ thẻ (`STUDY_SET`, `STUDY_SET_REPORT`), Quản lý cửa hàng (`SHOP_TYPE`, `SHOP_ITEM`), và Cộng đồng — chỉ quản trị viên thấy tab (`POST`, `COMMENT`). "Quản lý yêu cầu" giữ tab Nhật ký riêng của nó (đọc thẳng bảng yêu cầu). Ở tab Nhật ký thì ẩn nút ở tiêu đề (`useAdminLogTab`): hộp thoại nó mở nằm trong tab Quản lý

**Nhật ký thao tác (`admin_audit_logs`) — bốn quy tắc bắt buộc giữ:**

- **Thêm thao tác ghi mới cho quản trị viên là phải ghi nhật ký.** Gọi
  `recordAdminAction` của `admin/admin-audit.service.ts` ngay trong service, **cùng
  transaction** với lệnh ghi chính khi được (truyền `tx`): thao tác đã xảy ra mà không có
  dòng nhật ký là nhật ký nói dối, còn dòng cho một thao tác đã rollback là bịa. Thao tác
  xoá thì ghi TRƯỚC lệnh xoá — xoá xong không còn tên để chụp. Thêm giá trị vào
  `AdminAction` (`shared/constants/admin-audit.ts`) và nhãn vào `fe/src/features/admin/audit-labels.ts` + `en.ts`.
  Màn quản lý MỚI thì bọc nội dung trong `AdminLogTabs` với đúng `targetTypes` của nó.
- **Chỉ thêm, không sửa, không xoá** — kể cả với quản trị viên. API chỉ có hai route đọc.
- **Chụp TÊN, không chỉ id** (`actor_name`, `target_label`): người thực hiện và đối tượng
  đều có thể bị xoá sau đó. `action`/`target_type` là chuỗi, danh mục nằm trong mã nguồn —
  thêm thao tác mới không phải migrate enum.
- **Chỉ ghi khi có gì đổi** (`diffFields` trả null thì bỏ qua), và **không bao giờ ghi
  blob** (ảnh vật phẩm chỉ ghi "đã thay ảnh"). Quản trị viên xoá bài/bình luận của NGƯỜI
  KHÁC ở Cộng đồng cũng được ghi; tự xoá bài của mình thì không.

Ba quy tắc an toàn bắt buộc giữ khi sửa module này (đã cài trong `admin.service.ts`):
không tự hạ quyền/khoá/xoá chính mình, không xoá hay hạ quyền **quản trị viên hoạt
động cuối cùng** (mất hết admin thì phải sửa tay trong DB mới vào lại được), và khoá
tài khoản thì **thu hồi luôn refresh token** — nếu không, người bị khoá vẫn dùng tiếp
tới khi token hết hạn 30 ngày.

**Quản trị viên KHÔNG đặt mật khẩu hộ người dùng.** Endpoint
`POST /admin/users/:id/reset-password` đã bị gỡ bỏ, đừng thêm lại. Việc cấp lại mật khẩu
chỉ đi qua màn "Quản lý yêu cầu": quản trị viên **duyệt**, còn mật khẩu mới do chính người
dùng đặt. Hai lý do: giữ cả hai đường là hai cách làm cùng một việc, và đường cũ là cách
duy nhất khiến quản trị viên **biết** mật khẩu của người dùng rồi phải tự tìm kênh báo lại.
Toàn bộ luồng mô tả trong `docs/luong-quen-mat-khau.md` — đọc file đó trước khi sửa.

### Quản lý tính năng (`/admin/features`)

Quản trị viên bật/tắt từng tính năng của người học bằng công tắc. Tắt thì mục biến mất
khỏi sidebar và gõ thẳng URL ra trang 404. Toàn bộ thiết kế:
`docs/ke-hoach-quan-ly-tinh-nang.md` — đọc trước khi sửa.

Sáu quyết định bắt buộc giữ:

- **Danh mục ở `shared/src/constants/features.ts`, trạng thái ở bảng `feature_flags`.**
  Thêm tính năng mới là thêm code, không phải thêm dòng DB. Chuyển danh mục xuống DB thì
  kéo code về xong tính năng mới sẽ im lặng không chạy vì máy đó quên chèn dòng.
- **Thiếu dòng trong `feature_flags` nghĩa là BẬT.** Đừng đổi thành mặc định tắt.
- **`requireFeature` trả 404, không trả 403** — với người học, tính năng đã tắt là không
  tồn tại, không phải "có nhưng bạn không được phép". Guard gắn ở chỗ mount router trong
  `app.ts`; riêng `REPORT` gắn trên đúng route `/statistics/report` vì trang Tổng quan
  luôn phải chạy.
- **Không có cờ cho `auth`, `admin`, `profile`, `notifications` và trang Tổng quan.** Tắt
  được chúng là tự khoá cửa nhà mình.
- **`/community` có `adminBypass`; `/topics` không gắn cờ nào.** Tắt Cộng đồng không được
  khoá luôn người kiểm duyệt, tắt Thư viện không được làm quản trị viên mất khả năng soạn
  bộ "Hệ thống" (`/topics` giờ chỉ cho quản trị viên).
- **Tắt là đảo ngược được.** Không dọn `ActivityLog`, không xoá `Goal`/`Habit`, không
  tính lại streak — bật lại là người học thấy lại đúng chỗ đang dở.

Ở FE có ba mức dùng cờ, đừng lẫn: hiển thị (`useFeature`) mặc định BẬT khi chưa biết để
giao diện không nháy; gọi API (`useFeatureQueryEnabled`) thì CHỜ biết chắc; chặn route
(`Gated`) thì chưa biết là chưa vẽ gì.

**Quản trị viên KHÔNG có tính năng của người học**: không cấp độ, không XP, không chuỗi
ngày, không phần thưởng, không nhắc nhở học tập. Route guard `Learner` đã chặn các màn
hình học, nhưng những chỗ **dùng chung cho hai vai trò phải tự lọc** — quên lọc thì admin
thấy một dãy số 0 vô nghĩa và tưởng hệ thống đếm sai:

- `Sidebar`, `QuickStats` (thanh trên cùng) và **trang cá nhân**: ẩn khối học tập và
  **không gọi API của người học** (`useLevel(isLearner)`, `useStreak(isLearner)`…) — gọi rồi
  bỏ đi chỉ tốn request và làm log nhiễu.
- **Cron nhắc nhở** (`be/src/jobs/reminder.job.ts`) lọc `user.role === USER`. Lọc ở job chứ
  không ở chỗ tạo cấu hình, vì một tài khoản có thể được nâng lên quản trị **sau khi** đã có
  sẵn cấu hình nhắc nhở.

## Kiến trúc & tech stack

| Lớp | Công nghệ | Lý do |
|---|---|---|
| Web | React + Vite + TypeScript, TailwindCSS + shadcn/ui, React Router, TanStack Query, Zustand | DX nhanh, hệ sinh thái lớn |
| Mobile | React Native (Expo) + NativeWind | tránh setup native, `expo-notifications` tích hợp push dễ |
| Backend | Node.js + **Express** + TypeScript | đã chốt Express (không dùng Fastify): tài liệu/ví dụ nhiều, quy mô vài trăm user không cần hiệu năng của Fastify |
| ORM/DB | Prisma + **MySQL** | quan hệ dữ liệu rõ ràng cho habit/streak/SRS |
| Validate | Zod, dùng chung schema FE/BE qua `shared/` | tránh lệch rule validate 2 phía |
| Auth | JWT tự triển khai (bcrypt hash password), không phụ thuộc bên thứ 3 | |
| Push notification | OneSignal (free tier) | hỗ trợ cả web + mobile; **lịch gửi do `be/src/jobs` quyết định**, OneSignal chỉ là kênh gửi (xem "Quy tắc xây dựng tính năng mới") |
| Monorepo | pnpm workspace | nhẹ, đủ dùng cho quy mô nhỏ |

## Cấu trúc thư mục

```
enghabit/
├── fe/                # Web (React + Vite) — features/{auth,goals,habits,todos,library,study,statistics,notifications,rewards,shop,friends,chat,admin}/
├── be/                # Backend (Node + Prisma) — modules/{...cùng tên feature với fe...}/
├── mobile/            # React Native (Expo) — thêm sau, cùng tên feature
├── shared/            # @enghabit/shared: schemas (Zod), constants/enum, srs/ (SM-2), streak/ (tính streak)
├── docs/              # ERD, API spec, architecture notes
└── .github/workflows/ # CI
```

Bên trong `be/src/modules/<feature>/`: `routes.ts → controller.ts → service.ts → schema.ts`.
Bên trong `fe/src/features/<feature>/`: `components/`, `hooks/`, `api.ts`, `types.ts`.

Tên feature/module phải **giống hệt nhau giữa `fe` và `be`** (`auth`, `goals`, `habits`, `todos`, `library`, `study`, `statistics`, `notifications`, `rewards`, `shop`, `leaderboard`, `friends`, `chat`, `feature-flags`, `ai`, `admin`) — không đổi tên tuỳ tiện giữa hai phía.

**Hai quy ước bắt buộc khi scaffold:**

- `be/src/lib/prisma.ts` export **một Prisma Client instance duy nhất** (singleton, có guard cho hot-reload dev). Không được `new PrismaClient()` ở bất kỳ file nào khác — mỗi instance mở một pool riêng, hot-reload sẽ làm cạn connection của MySQL và gây lỗi rất khó truy nguyên.
- `shared/` build ra `dist/` bằng `tsup`; `fe`, `be`, `mobile` import từ bản build, **không** import thẳng file `.ts` nguồn. Lý do: Metro (React Native) không resolve TS source qua symlink của workspace nếu không cấu hình thêm — build sẵn giúp cả 3 app dùng chung một cách nhất quán.

## Data model cốt lõi (tóm tắt)

`ActivityLog` là **nguồn sự thật duy nhất** cho mọi hoạt động học (học từ, ôn flashcard, làm quiz, check-in habit). Chi tiết entity xem `docs/er-diagram.md` khi được tạo.

`LoginEvent` là **nguồn sự thật cho mọi số liệu lượt truy cập**: mỗi lần đăng nhập,
kể cả thất bại, ghi một dòng (`success`, `reason`, IP, user-agent). `User.lastLoginAt`
chỉ là bản sao cho nhanh, luôn tái tạo được từ bảng này — không tính lượt truy cập từ
`RefreshToken` hay bất kỳ nguồn nào khác. Khác với `ActivityLog`, `LoginEvent` group
theo **ngày giờ máy chủ**, không theo `local_date`: đây là sự kiện kỹ thuật của hệ
thống, không gắn với "một ngày học" của riêng người dùng nào.

**`UserStreak` là dữ liệu dẫn xuất (cache), không phải nguồn sự thật.** Bảng này lưu sẵn `current_streak`/`longest_streak` chỉ để đọc nhanh, và luôn phải tái tạo được 100% từ `ActivityLog` **cộng với các ngày đã được bù trong `streak_freezes`** (vật phẩm giữ chuỗi — xem mục dưới). Vì vậy:

- Bắt buộc có script `be/prisma/scripts/recompute-streak.ts` tính lại `UserStreak` từ `ActivityLog` (chạy được cho 1 user hoặc toàn bộ user).
- Khi phát hiện streak sai: chạy lại script này, **không sửa tay** giá trị trong bảng.
- Thống kê ngày/tuần/tháng **tính trực tiếp từ `ActivityLog`** (query on-the-fly), không tạo bảng tổng hợp riêng — ở quy mô vài trăm user, thêm bảng tổng hợp chỉ làm tăng nguy cơ lệch số liệu mà không có lợi ích thực tế.
- **Bảng xếp hạng cũng vậy**: `leaderboard.service` group `ActivityLog` theo user mỗi lần đọc, không có bảng điểm riêng. Điểm xếp hạng dùng lại đúng `xpFromActivityCounts` của `shared/level` — dựng thang điểm riêng cho bảng xếp hạng là tạo ra hai cách tính song song, và người dùng sẽ thấy "cấp độ nói một đằng, thứ hạng nói một nẻo". Chỉ xếp hạng tài khoản `USER` đang `ACTIVE`. Bảng Tuần/Tháng xem được kỳ cũ (`date` = một ngày trong kỳ, `resolveLeaderboardPeriod` của `shared/leaderboard`); kỳ đã qua **tự chốt số** vì truy vấn chặn cả hai đầu `local_date` — không lưu bảng kết quả kỳ, lưu là thêm nguồn số liệu thứ hai. Đồng hồ đếm ngược tới `closesAt` = 00:00 ngày sau kỳ theo giờ người xem.
- **Khối "Chỉ số học tập" ở trang Tổng quan** (`InsightsSection`) đọc ba endpoint tính tại chỗ, không bảng nào mới: `/study/insights` (vốn từ theo `memoryStateOf`, lịch ôn 7 ngày, độ chính xác từ `card_reviews`), `/statistics/insights` (tuần này so với CÙNG SỐ NGÀY tuần trước, giờ học từ `occurred_at` đổi sang giờ người dùng bằng `localHourOf` trong code) và `/leaderboard/me` (hạng tuần, xếp bằng chính `scoreUsers` của bảng xếp hạng — không tự đếm lại).

### Mục tiêu và thói quen (module `goals` + `habits`)

Mục tiêu là ĐÍCH (có hạn), thói quen là VIỆC LẶP LẠI để tới đích; thói quen gắn được vào
một mục tiêu (`habits.goal_id`, xoá mục tiêu thì chỉ mất liên kết). Sáu quyết định bắt
buộc giữ:

- **Thói quen tự động (`auto_activity`) KHÔNG lưu check-in.** Trạng thái từng ngày chấm
  lại từ `ActivityLog` mỗi lần đọc (`loadHabitDays` trong `habit.service`), như tiến độ
  nhiệm vụ ngày — chép sang `habit_check_ins` là nguồn số liệu thứ hai. Loại này không
  cho check-in tay (400), và không nhận `HABIT_CHECKIN` làm nguồn.
- **Tích tay ghi tối đa MỘT dòng `HABIT_CHECKIN` mỗi ngày** (`dedupeKey =
  HABIT_CHECKIN:<local_date>`), dù tích bao nhiêu thói quen. Tích tay là việc app không
  kiểm được: mỗi lượt một dòng thì mười thói quen "abc" là 120 XP/ngày. Một dòng vẫn đủ
  giữ chuỗi và làm nhiệm vụ "Check-in 1 thói quen". Hệ quả: số "Check-in thói quen" ở
  thống kê là số NGÀY có tích tay, không phải số lượt.
- **Mức tối thiểu vẫn tính là đã làm.** Chấm bằng `habitDayLevel` của `shared/habit` —
  một chỗ duy nhất cho BE (nhắc nhở, tỷ lệ), FE (dải 7 ngày). Đạt mức tối thiểu vẽ bằng
  VIỀN, làm đủ thì tô kín: khác nhau ở hình, không chỉ ở màu.
- **"Đã làm trong kỳ chưa" chỉ hỏi `isHabitPeriodDone`** — thói quen hằng tuần cần đủ
  `times_per_week` ngày trong tuần. Job nhắc nhở hỏi `habitService.isHabitDoneThisPeriod`,
  không tự đếm `habit_check_ins` (thói quen tự động không có dòng nào ở đó).
- **Mục tiêu có điểm đích tự chuyển `COMPLETED` khi đạt**: `STREAK_TARGET` và chu kỳ
  `TOTAL` (cộng dồn từ ngày bắt đầu). Để ACTIVE thì mỗi ngày học sau đó lại một thông báo
  "Đã đạt mục tiêu!". Kết thúc (tay hay tự động) chốt `end_date`, không mở lại được.
- **Tạm dừng mục tiêu là cột `paused_at`, không phải giá trị `status`** — mục tiêu tạm
  dừng vẫn là mục tiêu đang theo dõi. Dừng thì thôi đo tiến độ và thôi chúc mừng; tiếp
  tục thì `end_date` lùi đúng số ngày đã dừng. Chưa làm: trang Báo cáo vẫn chấm mục tiêu
  trong những ngày nó tạm dừng.

Tên hiển thị của mục tiêu luôn lấy qua `goalName(type, period)` (`fe/src/shared/lib/labels.ts`),
không ghép "{loại} {chu kỳ}". Tên enum `VOCAB_PER_DAY`, `MINUTES_PER_DAY`, `LESSONS_PER_WEEK`
là lịch sử, không phải nghĩa — cả ba giờ đặt được theo ngày, theo tuần hoặc cộng dồn.
Dự báo ngày đạt (`forecastGoal`) và quy đổi chỉ tiêu cho báo cáo (`expectedForRange`)
đều ở `shared`; mục tiêu cộng dồn không có hạn bị loại khỏi trang Báo cáo vì không chia
được chỉ tiêu theo khoảng.

### Việc cần làm (module `todos`)

Danh sách việc trong ngày, mở từ sidebar (trang `/todos`) hoặc từ nút trên thanh trên
cùng (bảng thả xuống, không rời màn hình đang mở). Đặc tả đầy đủ:
**`docs/ke-hoach-viec-can-lam.md`** — đọc trước khi sửa.

Năm quyết định bắt buộc giữ:

- **KHÔNG ghi `ActivityLog`**, đúng như `rewards`. Bấm tích một dòng không phải hoạt động
  học — ghi vào đó thì gõ "abc" rồi bấm tích là đủ giữ streak vô hạn mà không học chữ nào.
  Hệ quả: **không thêm "việc lặp lại"** vào module này. Việc lặp theo lịch đã là `Habit`,
  thứ CÓ ghi `ActivityLog`; dựng cơ chế lặp thứ hai là hai chỗ cùng nhắc một chuyện.
- **Ba chỗ hiện việc cần làm dùng CHUNG một khoá cache** `todoKeys.day(today)`: trang,
  bảng thả xuống và huy hiệu trên sidebar. Đây là toàn bộ cơ chế "đồng bộ đồng thời" —
  chúng đọc chung một ô cache chứ không giữ state riêng rồi đồng bộ với nhau, nên không
  thể lệch, và ba chỗ chỉ tốn một request. Đừng tách endpoint đếm riêng cho huy hiệu.
- **`GET /todos` trả kèm `overdue`** — việc chưa xong của các ngày TRƯỚC, và chỉ khi đang
  xem hôm nay. Thiếu khối này thì việc quên làm hôm qua biến mất lặng lẽ lúc sang ngày
  mới. Ở giao diện nó nằm trong thẻ riêng, không trộn vào danh sách hôm nay: nó thuộc
  ngày khác, trộn vào rồi bấm xong là ghi nhận nhầm ngày.
- **`DELETE /todos/done` phải khai TRƯỚC `DELETE /todos/:id`.** Express khớp theo thứ tự
  khai báo; đặt sau thì `done` rơi vào nhánh `/:id` và người dùng nhận "ID không hợp lệ"
  cho một nút hoàn toàn hợp lệ.
- **Danh sách không đẩy việc đã xong xuống cuối**, và `done_at` do backend đặt. Danh sách
  nhảy chỗ ngay lúc vừa bấm tích khiến người dùng bấm nhầm dòng kế tiếp; còn để client gửi
  `done_at` thì đồng hồ máy người dùng sai là dữ liệu sai theo.

### Phần thưởng động viên (module `rewards`)

Điểm danh hằng ngày, ba nhiệm vụ ngày và vật phẩm giữ chuỗi. Bốn quy tắc bắt buộc:

- **Không ghi `ActivityLog`.** Điểm danh và nhận thưởng KHÔNG phải hoạt động học. Ghi vào
  đó thì bấm một nút là đủ giữ streak, và mọi thống kê học tập sẽ nói dối.
- **Thưởng bằng xu, không bằng XP.** XP suy ra từ `ActivityLog` nên không thể tặng thêm.
  Xu có sổ cái riêng `coin_transactions`; **số dư = `SUM(amount)`**, không có cột số dư —
  cùng lý do với thống kê tính thẳng từ `ActivityLog`.
- **Chống nhận trùng bằng ràng buộc `@@unique([userId, dedupeKey])` của DB**, không bằng
  đọc-rồi-ghi: hai request bấm cùng lúc đều đọc thấy "chưa nhận" và sẽ cùng ghi. Khoá dạng
  `DAILY_CHECKIN:<local_date>` và `MISSION:<id>:<local_date>` (sinh bởi `shared/rewards`).
- **Tiến độ nhiệm vụ không lưu ở đâu cả** — chấm lại từ `ActivityLog` của ngày local đó
  mỗi lần đọc, và chấm lại lần nữa ở BE khi nhận thưởng (không tin số FE gửi lên).

Vật phẩm giữ chuỗi (`streak_freezes`) là ngoại lệ duy nhất được phép tác động vào
`UserStreak` ngoài hoạt động học:

- Mỗi dòng là một vật phẩm; `used_on_date` null = còn trong kho. `@@unique([userId, usedOnDate])`
  chặn bù hai vật phẩm cho cùng một ngày (MySQL cho phép nhiều NULL trong unique index).
- Ngày được bù **nối lại mạch nhưng không cộng thêm ngày** vào chuỗi — logic ở
  `shared/streak/applyFrozenDay`, không viết lại ở nơi khác.
- Việc tiêu vật phẩm do **job `be/src/jobs/streak-freeze.job.ts`** làm tự động, không phải
  nút bấm: hôm người dùng quên học cũng là hôm họ không mở app, để họ tự bấm thì vật phẩm vô dụng.
- `recompute-streak` **phải đọc cả `streak_freezes`**, nếu không mỗi lần chạy script là một
  lần xoá sạch công dụng của vật phẩm người dùng đã mua.

### Cửa hàng, Ví và Kho vật phẩm (module `shop`)

Đầu ra thứ hai của xu, sau vật phẩm giữ chuỗi. Ba màn của người học — `/shop`, `/wallet`,
`/inventory` — cùng một feature vì mua một món là cả ba phải đổi. Quản trị viên CRUD ở
`/admin/shop`. Đặc tả đầy đủ: **`docs/ke-hoach-cua-hang-vat-pham.md`** — đọc trước khi sửa.

Bảy quyết định bắt buộc giữ:

- **Mua hàng KHÔNG ghi `ActivityLog`** và không cộng XP, đúng như `rewards`. Mua một con
  linh vật không giúp ai nhớ thêm từ vựng.
- **Chống mua trùng bằng `dedupeKey = SHOP_ITEM:<itemId>`** của `coin_transactions`. Mỗi
  vật phẩm mua một lần vĩnh viễn, nên khoá không cần phần ngày hay phần ngẫu nhiên —
  `@@unique([userId, dedupeKey])` vừa chặn bấm hai lần vừa chặn sở hữu trùng. Nếu sau này
  có vật phẩm tiêu hao thì khoá của RIÊNG loại đó mới thêm phần ngẫu nhiên.
- **Trừ xu là ghi MỘT DÒNG ÂM**, số dư vẫn là `SUM(amount)`. Việc kiểm tra số dư và ghi
  dòng trừ nằm trong cùng một transaction có `SELECT ... FOR UPDATE` trên dòng user, y
  như `buyStreakFreeze` — hai lệnh mua hai vật phẩm KHÁC NHAU cùng lúc thì khoá
  `dedupeKey` không cứu được vì hai khoá khác nhau.
- **Danh mục LOẠI nằm dưới DB** (`shop_item_types`), ngược với `FeatureKey`: quản trị viên
  tự thêm loại mới và việc đó không cần deploy. FE chỉ biết hiển thị các `slug` có trong
  `KnownItemSlug` (`shared/shop`) và **có nhánh mặc định** — loại lạ vẫn mua, vẫn chọn dùng
  được, chỉ chưa gắn vào đâu trong giao diện. Loại lạ không được làm vỡ màn hình nào.
- **"Mỗi loại một vật phẩm" ép bằng khoá chính `(user_id, type_id)`** của
  `user_equipped_items`. Xoá-rồi-ghi trong service thì hai request cùng lúc để lại hai
  dòng cho một loại và giao diện vẽ hai con linh vật chồng nhau.
- **Không xoá thứ người dùng đã trả xu để có.** `user_items → shop_items` dùng
  `onDelete: Restrict`; vật phẩm đã bán chỉ ngừng bán được bằng `isActive`. Loại đang có
  vật phẩm cũng chỉ tắt được, không xoá.
- **Ảnh vật phẩm có endpoint CÔNG KHAI** `GET /shop/items/:id/image`, mount TRƯỚC nhánh có
  guard trong `app.ts`. Thẻ `<img>` không gửi được header `Authorization`, và ảnh là tranh
  minh hoạ do quản trị viên soạn chứ không phải dữ liệu người dùng — khác hẳn tệp đính kèm
  của nhóm, thứ bắt buộc kiểm tra tư cách thành viên nên phải tải bằng fetch kèm token.
  Ảnh lưu blob ở bảng riêng `shop_item_images` (cùng lý do với `user_avatars`), URL mang
  `?v=<updated_at>` nên cache được một năm.
  Hai chỗ **chỉ vỡ khi trang và API khác origin** (đặt `VITE_API_URL`), qua Vite proxy thì
  không lộ: (1) backend trả `imageUrl` là đường dẫn **dưới gốc API** (`/shop/items/…`), tầng
  api của FE ghép với `API_BASE_URL` bằng `withImageSrc` — dùng thẳng làm `src` thì trình
  duyệt gọi ảnh vào máy phục vụ trang; (2) route ảnh ghi đè
  `Cross-Origin-Resource-Policy` của helmet thành `cross-origin` — để `same-origin` thì
  trình duyệt tải ảnh về rồi từ chối vẽ.

**Khung viền ảnh đại diện (`AVATAR_FRAME`)** — loại vật phẩm duy nhất NGƯỜI KHÁC thấy.
Năm quyết định bắt buộc giữ:

- **Khung mặc định KHÔNG phải vật phẩm.** Chưa đeo khung nào thì `Avatar` vẽ vòng trắng
  bằng CSS (`ring-white` + một nét `--line` ngoài cùng — thiếu nét đó thì vòng trắng trên
  thẻ trắng không ai thấy). Không có khung giá 0 trong kho.
- **Khung là ảnh PNG vuông, tâm trong suốt, phủ lên avatar**, to hơn avatar đúng
  `AVATAR_FRAME_SCALE` lần (`shared/shop`). Backend vẽ ảnh theo con số đó
  (`shop.frame-image.ts`), frontend phóng ảnh theo đúng con số đó — lệch là viền đè lên mặt.
- **Khung của người khác đi kèm DTO**: `avatarFrameUrl` ở `PostAuthor`, `LeaderboardEntry`,
  `GroupMemberRow`. Chỉ lấy qua `getEquippedFrameUrls` của `shop.frame.ts`, **một truy vấn
  cho cả trang** — không tự viết truy vấn ở module khác, không truy vấn theo từng dòng.
- **Khung của chính mình đọc từ kho** (`useMyFrameUrl`), không từ `/auth/me`: kho được ghi
  lại ngay khi đổi khung, còn thông tin đăng nhập nằm trong store. Đổi khung thì làm mới
  cả `communityKeys`, `leaderboardKeys`, `groupKeys` — không thì bài của chính mình vẫn
  mang khung cũ.
- **Tắt Cửa hàng là ẩn khung của MỌI người** (`getEquippedFrameUrls` trả rỗng, FE không gọi
  kho). Khung vẫn nằm trong `user_equipped_items`, bật lại là hiện lại.

`Avatar` (`shared/components/Sidebar.tsx`) là chỗ **duy nhất** vẽ khung. Thêm màn mới hiện
người dùng thì truyền `frameUrl`, đừng tự vẽ khung. `apiUrl` gọi hai lần không ghép hai lần,
vì khung của mình (từ kho, đã ghép) và của người khác (từ DTO, chưa ghép) cùng vào đây.

Hai điều nhỏ dễ làm sai ở màn Ví:

- **Dòng 0 xu (vật phẩm tặng miễn phí) xếp vào CHI.** Bộ lọc Chi phải là `amount <= 0`;
  nếu Thu là `> 0` mà Chi là `< 0` thì dòng 0 xu biến mất khỏi **cả hai** tab.
- **`pricePaid` lưu giá tại thời điểm mua.** Lịch sử ví đọc cột đó, không join sang
  `shop_items.price` — quản trị viên đổi giá về sau không được làm sai lịch sử của người đã mua.

**Danh mục cửa hàng nằm trong MÃ NGUỒN và server tự nạp lúc khởi động.** Migration tạo
bảng nhưng không mang dữ liệu, còn hook sau `git pull` cố ý không chạy seed — nên nếu danh
mục chỉ nằm trong `prisma/seed.ts` thì máy vừa kéo bản có loại vật phẩm mới sẽ thiếu loại
đó cho tới khi có người nhớ chạy seed. Vì vậy:

- Danh mục ở `be/src/modules/shop/shop.catalog-data.ts`, **trong `src/`** để được biên dịch
  cùng server (kể cả bản `dist` chạy bằng `node`, nơi không có `tsx`).
- `server.ts` gọi `seedShopCatalog` **sau khi mở cổng và không chờ**, lỗi chỉ ghi log —
  một lỗi DB lúc nạp mấy con linh vật không được làm cả API ngừng phục vụ.
- `seedShopCatalog` có **đường nhanh** theo từng loại: đủ vật phẩm và đủ ảnh thì thoát sau
  vài câu đếm. Cần nó vì `tsx watch` khởi động lại server sau mỗi lần lưu file.
- **Không ghi đè vật phẩm đã có**, chỉ bù ảnh nếu thiếu: quản trị viên sửa giá ở
  `/admin/shop` thì lần khởi động sau không được đặt lại giá về mặc định.
- Hàm **không** mua hộ tài khoản nào — mua hộ là trừ xu thật trong ví. Phần mua hộ chỉ nằm
  ở `prisma/seed.ts` cho tài khoản mẫu, và nó gọi lại đúng `seedShopCatalog` nên DB vừa
  seed và DB chỉ chạy server không bao giờ có hai bộ linh vật khác nhau.

Ảnh linh vật mẫu trong seed **do chính seed vẽ ra** (`makeMascotPng`, PNG nền trong suốt),
không tải từ trang nào: đồ án có thể công bố nên ảnh không rõ giấy phép là rủi ro thật, và
20 tệp PNG trong git thì không ai xem được lúc đọc diff. Quản trị viên tải ảnh thật lên ở
`/admin/shop` là ghi đè hình tự sinh.

### Quy ước thời gian & định nghĩa "một ngày học"

Đây là nguồn gây bug lớn nhất của tính năng streak, nên chốt cứng như sau:

- Mọi mốc thời gian lưu trong DB ở dạng **UTC** (`DATETIME`), gồm cả `ActivityLog.occurred_at`.
- `ActivityLog` **bắt buộc có thêm cột `local_date` (kiểu `DATE`)** — là ngày theo timezone của user tại thời điểm ghi log, tính một lần ở BE khi tạo bản ghi.
- Mọi phép tính streak và thống kê ngày/tuần/tháng đều **group theo `local_date`**, tuyệt đối không convert timezone trong câu SQL. Cách này giúp query đơn giản, chạy nhanh và cho kết quả ổn định kể cả khi user đổi múi giờ.
- Timezone của user lưu ở `User.timezone` (chuỗi IANA, vd `Asia/Ho_Chi_Minh`), mặc định `Asia/Ho_Chi_Minh` khi đăng ký.

## Quy chuẩn kết nối database

- **Toàn bộ kết nối tới MySQL đi qua Prisma** (`be/prisma/schema.prisma` + Prisma Client) — không mở kết nối MySQL trực tiếp bằng driver khác trong code (`mysql2`, raw connection...) trừ trường hợp bất khả kháng phải ghi rõ lý do bằng comment.
- **Connection string** đặt trong biến môi trường `DATABASE_URL` (`.env` ở `be/`), theo format `mysql://<user>:<password>@<host>:<port>/<database>`. Không hardcode host/user/password trong code.
- **Bắt buộc khai báo `connection_limit`** trong `DATABASE_URL`, vd `?connection_limit=5`. Để Prisma dùng pool mặc định thì mỗi lần `tsx watch` khởi động lại là mở thêm một loạt kết nối, MySQL hết slot và app chết với thông báo lỗi khó hiểu.
- **Database và toàn bộ bảng dùng charset `utf8mb4`** (collation `utf8mb4_unicode_ci`). Bắt buộc, vì dữ liệu có tiếng Việt có dấu và có thể có emoji — phát hiện muộn sẽ phải migrate lại toàn bộ dữ liệu.
- Repo chỉ commit `be/.env.example` (giá trị mẫu, không có secret thật). File `.env` thật nằm trong `.gitignore`, tuyệt đối không commit.
- **Hệ thống chỉ chạy local, không còn môi trường deploy** (đã gỡ Vercel, Render và hướng dẫn Aiven ngày 10/12/2026). Mỗi máy dùng **MySQL (MariaDB) của XAMPP trên chính máy đó** — database `enghabit`, `mysql://root:@localhost:3306/enghabit?connection_limit=5` (xem `README.md` > Bước 4). Mỗi máy một bộ dữ liệu riêng, chạy được khi không có mạng. Không trỏ `DATABASE_URL` vào database hosted nào (kể cả `defaultdb` cũ trên Aiven nếu còn).
- **Đổi schema** chỉ được thực hiện qua `prisma migrate dev` (người viết migration) và `prisma migrate deploy` (máy kéo migration về) — không sửa tay bảng/cột trực tiếp trên MySQL, kể cả qua GUI.
- **Ngoài lúc tự viết migration chỉ dùng `pnpm db:deploy`.** `migrate dev` được phép xoá và tạo lại database khi thấy lệch, chạy tự động là mất sạch dữ liệu local.
- **Đồng bộ máy sau khi kéo code có HAI lớp**, vì thiếu một bước là app vẫn chạy nhưng chạy bản cũ (`shared/dist` cũ, Prisma Client cũ, DB thiếu bảng) — nhìn từ ngoài giống "pull về mà không thấy thay đổi":
  - Hook `.githooks/post-merge` + `post-rewrite` (cho `pull --rebase`), phần việc chung ở `sync.sh`: `pnpm install`, `build:shared`, `migrate deploy`, `prisma generate` tuỳ theo commit đụng vào đâu. `pnpm install` tự bật hook (script `prepare`); máy cũ bật tay bằng `pnpm hooks:install`. Hook cố ý **không** chạy seed, vì seed đặt lại dữ liệu mẫu về trạng thái gốc.
  - `pnpm dev:be` / `pnpm dev:fe` chạy `scripts/dev-preflight.mjs` trước: tự phát hiện lockfile mới hơn lần cài, `shared/src` mới hơn `shared/dist`, schema khác bản Prisma Client đang có, rồi chạy `migrate deploy`. Lớp này bắt mọi cách kéo code mà hook không thấy (GitHub Desktop, tải zip, hook chưa bật, hook chạy lúc MySQL tắt).
  - Trên Windows, `prisma generate` lỗi `EPERM` khi một backend khác đang chạy giữ file engine — tắt hết dev server trước khi pull/chạy lại.
- **Quy ước đặt tên:** model trong Prisma dùng `PascalCase` số ít (`ActivityLog`), nhưng bắt buộc `@@map` sang tên bảng `snake_case` số nhiều (`activity_logs`) và `@map` cho cột (`local_date`). Không có quy ước này, tên trong code và tên nhìn thấy trong DBeaver sẽ khác nhau, gây nhầm lẫn khi debug.
- **Bật Prisma query log ở môi trường dev** (`log: ['query', 'error', 'warn']`) để thấy SQL thật sinh ra — cần thiết khi truy vết sai lệch số liệu thống kê. Production chỉ log `error`, `warn`.
- **Seed data** (`be/prisma/seed.ts`) phải đủ để chạy thử ngay sau khi clone: 1 tài khoản admin, 1 tài khoản user mẫu, vài chủ đề + từ vựng + câu hỏi quiz. Seed phải **idempotent** (dùng `upsert`), chạy nhiều lần không tạo dữ liệu trùng.
- **Công cụ xem/thao tác dữ liệu:**
  - `npx prisma studio` — dùng chính để xem, thêm/sửa/xoá dữ liệu nhanh khi dev/debug
  - **DBeaver Community** — dùng khi cần viết SQL thô để kiểm tra join phức tạp (vd đối chiếu `ActivityLog` với `UserStreak`), miễn phí, kết nối bằng cùng connection string
  - Không cài thêm công cụ khác ngoài 2 công cụ trên nếu không cần thiết, tránh mỗi người dùng một phần mềm khác nhau gây khó đồng bộ quy trình

## Quy tắc viết code

- **Không dùng `confirm()`, `alert()`, `prompt()` của trình duyệt.** Hỏi xác nhận thì gọi
  `useConfirm()` (`shared/components/ConfirmDialog`), báo kết quả thì gọi `useToast()`.
  Lý do: hộp thoại gốc không theo bảng màu và chế độ tối của app, khoá cứng cả tab trong
  lúc chờ, không đặt được nhãn nút, và bị chặn hoàn toàn trên vài trình duyệt di động —
  người dùng bấm nút mà không có gì xảy ra.

- **Không dùng `<select>` gốc, dùng `Select`** (`shared/components/Select.tsx`, xuất qua `ui`).
  Danh sách của `<select>` gốc do hệ điều hành vẽ, không theo theme và chế độ tối. `Select`
  giữ cách gọi của `<select>` (con `<option>`, `onChange(e)` đọc `e.target.value`), cả ô kể
  cả mũi tên là vùng bấm, danh sách vẽ qua portal để không bị thân hộp thoại cắt cụt. Thanh
  bộ lọc dạng viên dùng `variant="pill"` + `inlineLabel`.

- TypeScript strict mode ở cả `fe`, `be`, `mobile`, `shared`. Không dùng `any` trừ khi kèm comment giải thích lý do.
- Mỗi module BE bắt buộc theo đúng luồng `routes → controller → service → schema (Zod) → Prisma`. Không viết business logic trong route hoặc controller.
- File tiện ích đặt tên cụ thể theo domain (`streak-calculator.ts`, `timezone.util.ts`) — không tạo `helpers.ts`/`common.ts` chung chung làm nơi chứa đồ tạp.
- Dùng `async/await`, không dùng `.then()` chain. Mọi promise phải được bắt lỗi (try/catch hoặc error middleware), không để unhandled rejection.
- Format/lint theo cấu hình ESLint + Prettier ở root, áp dụng chung cho cả 3 app.

## Quy chuẩn màu và logo (frontend)

> Bộ quy tắc phối màu đầy đủ (26 quy tắc, có mã R1-R26 để trích dẫn) nằm trong
> **`docs/color-rules.md`**. Đọc file đó trước khi đổi bất kỳ màu nào, và chạy lại
> bảng đối chiếu tương phản ở cuối file sau khi đổi.

- Màu thương hiệu khai báo trong `fe/src/index.css` dưới dạng **kênh màu** (`--brand: 19 112 114;`),
  không phải hex. Tailwind cần dạng này để áp được độ mờ (`text-ink/70`, `bg-brand/20`);
  nếu khai báo hex thuần, các class có `/` **bị bỏ qua âm thầm** — không báo lỗi, chỉ mất màu khi chạy.
- **Nền nhạt thì chữ đậm (R26):** theme sáng giữ chữ phụ ≥ 8.5:1, chữ mờ ≥ 6.5:1 trên mọi nền
  nhạt; không làm mờ chữ bằng `opacity`/`text-…/70` để báo trạng thái.
- Các giá trị màu đã kiểm tra tương phản WCAG, **không đổi bằng cảm tính**. Đổi thì phải chạy lại
  bảng đối chiếu ở cuối `docs/color-rules.md`, trên **cả hai chế độ**.
- **Nền hệ thống là xanh pastel `#E7EFFA` — SÁNG ở chế độ sáng, navy `#141B26` ở chế độ tối.**
  Vẫn có hai bộ token chữ và dùng nhầm vẫn là lỗi im lặng: `content` (`--text*`, chữ **trong thẻ**,
  nền trắng) và `on-page` (`--on-page*`, chữ **ngoài thẻ**: sidebar, thanh trên cùng, tiêu đề trang).
  Hai nền khác độ sáng nên bậc chữ mờ không dùng chung được, và ở chế độ tối nền hệ thống còn tối
  hơn thẻ — ngược chiều với chế độ sáng.
- **Thẻ phải luôn có `border-line`.** Nền hệ thống và thẻ giờ đều sáng nên chỉ chênh nhau 1.16:1;
  bỏ viền, chỉ dựa vào bóng đổ, là thẻ tan vào nền.
- **`--brand` (`#6090CF`) chỉ đạt 3.29:1 trên nền trắng** — không dùng làm chữ. Link trong thẻ dùng
  `--brand-strong`, link trên nền hệ thống dùng `--on-page-link`. Đây đã là bậc sáng nhất còn đạt
  3:1 để làm nền nút; pastel nhạt hơn sẽ khiến nút chìm vào thẻ.
- **Panel đăng nhập luôn sáng ở cả hai chế độ**, nên chữ trên đó dùng `--on-accent` (tối ở mọi
  theme, mọi chế độ), tuyệt đối không dùng `--ink` — token này lật theo chế độ và sẽ thành chữ
  sáng trên nền sáng (1.47:1).

### Nút và chữ trên nền đặc

Mỗi theme đổi GIÁ TRỊ token, nên chữ trên nền đặc phải dùng token đi cặp với nền đó — token
đi cặp đổi cùng nhịp với nền ở mọi theme và đã được đo trong `check-contrast.mjs`. Ghép lệch
(vd `bg-brand text-content`) vẫn đọc được ở theme đang mở lúc viết code, rồi thành chữ sáng
trên nền sáng ở theme khác.

| Nền đặc | Chữ bắt buộc | Ghi chú |
|---|---|---|
| `bg-brand`, `bg-brand-hover` | `text-on-brand` | Theme tự chọn sáng/tối: Neo Brutal sáng là chữ TRẮNG |
| `bg-accent`, `bg-rank-silver`, `bg-rank-bronze`, `bg-brand-vivid` | `text-on-accent` | Luôn tối — nền vàng/kim loại/panel sáng ở mọi theme |
| `bg-success`, `bg-danger`, `bg-brand-strong`, `bg-accent-ink` | `text-on-fill` | |
| `bg-content`, `bg-ink` (nền đảo màu) | `text-surface` | |
| `bg-*-soft`, `bg-surface`, `bg-sunken` | chữ thường (`content*`, `brand-strong`, `success`…) | |

Bốn quy tắc khi làm nút hay giao diện mới:

- **Không dùng màu Tailwind cố định** (`text-white`, `bg-blue-500`…) trên nền màu. Lớp phủ tối
  `bg-black/50` sau hộp thoại là ngoại lệ duy nhất.
- **`--on-brand` và `--on-accent` là HAI token.** Đừng gộp lại: gộp là ép mọi theme dùng nút màu
  sáng, vì chữ trên nền vàng phải tối.
- **`--brand-hover` đi theo hướng giữ `--on-brand` đạt 4.5:1**: chữ tối thì nền sáng lên khi rê
  chuột, chữ trắng thì nền ĐẬM xuống (Neo Brutal sáng). Không có một chiều cố định.
- **Ưu tiên `<Button>`.** Nút tự viết tay có nền đặc phải mang class `ui-button` (móc để theme đổi
  dáng nút, vd viền và bóng khối của Neo Brutal) — thiếu móc là nút đó lệch dáng với cả app.

`pnpm --filter @enghabit/fe check:colors` soát cả bảng trên lẫn móc `ui-button`
(`fe/scripts/check-fill-text.mjs`), rồi chạy bảng tương phản. Thêm theme mới thì phải khai đủ
`--on-brand`, `--on-accent`, `--on-fill` trong khối token của nó.
- Thang màu biểu đồ (`--series-*`) và thang lịch hoạt động là hai bộ riêng, đã qua kiểm tra
  phân biệt cho người mù màu và tính đơn điệu độ sáng. Không hoán đổi thứ tự.
- **Tên hệ thống hiển thị là `ENG//HABIT`**, luôn dùng qua component `Wordmark`, không tự chèn thẻ
  `img` và không gõ tay chuỗi `ENG//HABIT` thành chữ. Tên là **ảnh** (`fe/public/wordmark.png` bản
  navy, `wordmark-dark.png` bản sáng màu) đã tách nền trong suốt từ bản thiết kế gốc — vì là ảnh
  nên **màu không đổi theo token**; đổi màu chữ của chính tên hệ thống thì phải chạy lại
  `fe/scripts/make-wordmark.py`.
  Chọn file theo **nền đang đứng**: khung app dùng `on="auto"` vì nền hệ thống pastel giờ sáng ở
  chế độ sáng và tối ở chế độ tối — component vẽ cả hai ảnh rồi để CSS ẩn bớt một theo đúng bộ
  selector của token. Panel đăng nhập `on="light"` vì nền ở đó luôn sáng. Tên gói npm
  `@enghabit/*` giữ nguyên, đó là định danh mã nguồn chứ không phải tên hiển thị.
- Logo: mèo xanh nền trong suốt, một ảnh duy nhất `fe/public/logo.png` cho mọi cỡ. Favicon
  (`icon-16/32/48.png`), `icon-192/512.png` (manifest) và `apple-touch-icon.png` (đặt trên nền
  pastel vì iOS tô đen vùng trong suốt) đều xuất từ cùng hình đó — đổi logo thì xuất lại cả
  bộ, không sửa lẻ. Không còn `mark.svg`. Luôn dùng qua component `Logo`, không tự chèn thẻ `img`.

### Giao diện (theme)

Người dùng chọn được **hai theme**: **Neo Brutal** (mặc định) và **Chibi Pastel**, ở mục
**Giao diện** của trang cá nhân (`/profile?tab=appearance`, `ThemePicker`) — bấm là áp dụng,
không có bước xem thử. Lưu localStorage (`enghabit-skin` + `enghabit-theme` cho sáng/tối);
sáng/tối chọn ở `ThemeToggle` trên thanh trên cùng. Theme Studio (`/profile/theme-studio`)
đã gỡ. Khối token của năm theme cũ (Quán cà phê, Chibi Bento, Chibi Glass, Chibi Dark, Cổ
điển) **vẫn còn trong `index.css`** và vẫn được `check-contrast.mjs` đo, chỉ không còn lối
chọn — ai đã lưu theme cũ thì `readStoredTheme` trả về Neo Brutal. Bản tối của Chibi Pastel
dùng bảng màu Chibi Dark, và `:root` vẫn là token Cổ điển, nên đừng xoá các khối đó tuỳ tiện.
Năm quy tắc bắt buộc giữ:

- **Component KHÔNG rẽ nhánh theo tên theme.** `ThemeProvider` (`fe/src/shared/theme/`) đặt
  ba thuộc tính `data-theme`/`data-palette`/`data-skin` lên `<html>`; mọi khác biệt (màu, font,
  bo góc, bóng, độ trong, bố cục Bento) là token hoặc luật CSS trong `fe/src/index.css`.
  Tailwind trỏ `rounded-lg/xl/2xl`, `shadow-card*`, `font-sans` vào token.
- **Selector theme là THUỘC TÍNH, không chỉ `:root`** — nhờ vậy ảnh thu nhỏ theme
  (`ThemeThumbnail`) vẽ đúng theme của nó bằng cách đặt ba thuộc tính lên một phần tử con
  mà không đụng theme đã lưu. Đừng viết lại token theo
  kiểu `:root[data-theme=…]`, và khối token Chibi giữ specificity (0,2,0) để thắng khối
  `@media` chế độ tối của theme Cổ điển.
- **Thêm theme = một dòng ở `THEMES` + một khối token + chạy `check-contrast.mjs`** (đo mười
  hai cột: Cổ điển, Chibi, Glass, Quán cà phê, Neo Brutal × sáng/tối, cộng hai thanh bên tối
  là quầy gỗ và Phthalo). Không sửa component nào. Theme đổi DÁNG control (viền, bóng) thì bám
  vào móc trung tính `ui-button`/`ui-control`/`ui-badge`/`shadow-card`/`app-sidebar`, không
  thêm prop theo theme cho component.
- **Không đặt `backdrop-filter` hay `transform` còn sót lại lên vùng có thể chứa hộp thoại.**
  Hộp thoại render tại chỗ (không portal); tổ tiên có filter/transform sẽ nhốt nó trong khung.
  Vì vậy Glass không làm nhoè thẻ, `page-in` không giữ trạng thái cuối, và `.ui-lift` bỏ nhấc
  thẻ khi bên trong có `[role='dialog']`.
- **Lớp nổi đè lên nội dung (menu thả xuống, hộp thoại, toast) dùng `bg-surface surface-solid`**
  để luôn đặc trong theme Glass — trong mờ ở đó là chữ hai lớp chồng lên nhau.

**Theme Quán cà phê** (`palette`/`skin` = `cafe`) có ba thứ các theme khác không có:

- **Thanh bên là quầy gỗ, tối ở cả hai chế độ.** Token "trên nền hệ thống" được ghi đè ngay
  trên phần tử `.app-sidebar`, nên mọi `text-on-page*` bên trong tự đổi bậc. KHÔNG ghi đè
  `--brand-soft`/`--brand-strong` ở đó: hộp chọn ngôn ngữ/giao diện mở trong ngăn kéo và vẽ
  `text-brand-strong` trên nền sáng.
- **Hình nền là SVG tự vẽ** trong `fe/public/cafe/` (vân gỗ, hạt nhiễu, hoạ tiết giấy dán
  tường) — không tải ảnh từ trang ngoài, cùng lý do với ảnh linh vật cửa hàng.
- **Cảnh nền động `AmbientScene`** (bụi sáng, đèn treo, tách cà phê bốc khói) luôn được vẽ
  trong `AppLayout` nhưng `display: none` trừ khi skin bật nó trong CSS. Nó `fixed` +
  `z-index: -1` và là anh em của nội dung, không bao giờ là tổ tiên — transform của nó
  không nhốt được hộp thoại. Giảm chuyển động thì bụi và khói biến mất, đèn và tách đứng yên.

**Theme Neo Brutal** (`brutal`): ba màu xanh Periwinkle `#7997E6`, Atlantis `#206ABC`,
Phthalo Blue `#0E155E` (vai trò từng màu ghi ở `docs/color-rules.md`), vàng `#FFD23F` là điểm
nhấn bổ sắc duy nhất. Viền `--edge` dày 2px và bóng khối lệch 4px chỉ áp lên thẻ
(`shadow-card`) và control; đường kẻ bên trong thẻ vẫn là `--line` mảnh. Thanh bên Phthalo tối
ở cả hai chế độ, tách khỏi mép màn hình thành khối bo góc từ `lg`. Đây là theme duy nhất có
chữ TRẮNG trên nút chính (chế độ sáng) — nên `--brand-hover` đậm xuống thay vì sáng lên.
Periwinkle không bao giờ làm chữ hay nền cho chữ trắng (2.84:1 trên trắng).

Linh vật `ChibiMascot` (bảy biểu cảm) là nhân vật của ứng dụng, KHÁC linh vật mua ở Cửa hàng
(`EquippedMascot`). Biểu cảm phải nói đúng sự thật: ăn mừng chỉ khi kết quả tốt, không chọn
ngẫu nhiên.

## Quy tắc xây dựng tính năng mới

### Checklist bắt buộc khi thêm một màn hình mới

Làm đủ 6 việc dưới đây rồi mới coi là xong. Ba việc đầu quên thì không ai thấy lỗi
ngay lúc code — màn hình vẫn chạy, chỉ sai lệch dần so với phần còn lại của app.

1. **Route + guard** trong `fe/src/routes/AppRoutes.tsx`: bọc `Learner` / `Admin` / `Feature`
   đúng vai trò, đặt `name` là tên màn hình (dùng cho Error Boundary).
2. **Breadcrumb**: thêm dòng vào `TRAILS` ở `fe/src/shared/lib/breadcrumbs.ts`. Màn hình phụ
   không có URL riêng thì gọi `useBreadcrumbTail(...)`.
3. **Ngôn ngữ**: mọi chữ đi qua `t()`, và **thêm bản dịch tiếng Anh vào `fe/src/shared/i18n/en.ts`**.
   Đây là bước dễ quên nhất vì thiếu bản dịch không làm vỡ gì cả — câu đó chỉ lặng lẽ hiện
   tiếng Việt giữa giao diện tiếng Anh.
4. **Nhãn thống nhất**: tên màn hình ở `Sidebar`, ở `TRAILS` và ở `name` của route phải
   **giống hệt nhau** — một màn hình chỉ có một tên, và chỉ cần một khoá dịch.
5. **Màu**: chữ trong thẻ dùng `content*`, chữ trên nền hệ thống dùng `on-page*`
   (xem `docs/color-rules.md`). **Chữ trên nền đặc (nút, huy hiệu, băng) dùng ĐÚNG token đi
   cặp với nền** — bảng ở mục "Nút và chữ trên nền đặc" bên dưới.
6. **Chạy kiểm tra**: `pnpm --filter @enghabit/fe check:i18n`, `pnpm --filter @enghabit/fe check:colors`
   và `pnpm --filter @enghabit/fe typecheck`. CI chạy cả ba nên thiếu bản dịch hay ghép lệch
   màu là build đỏ.

- Tạo tính năng mới luôn tạo đủ cặp `be/src/modules/<feature>` và `fe/src/features/<feature>` theo đúng khuôn mẫu đã có sẵn — không tự sáng tạo cấu trúc riêng cho 1 feature.
- Mọi hành động học tập của user phải ghi vào `ActivityLog`; streak/thống kê không được tính từ nguồn khác.
- **Thêm màn hình mới là phải khai báo breadcrumb.** `AppLayout` vẽ breadcrumb sẵn cho mọi
  route, nhưng nhãn lấy từ bản đồ `fe/src/shared/lib/breadcrumbs.ts` — quên khai báo thì
  route mới chỉ hiện mỗi mục gốc, người dùng không biết mình đang ở đâu. Ba việc bắt buộc
  khi thêm route:
  1. Thêm một dòng vào `TRAILS` trong `breadcrumbs.ts`, nhãn **giống hệt** nhãn ở `Sidebar`
     và ở route guard trong `AppRoutes.tsx` — một màn hình chỉ được có một tên.
  2. Không tự chèn breadcrumb trong trang. Trang chỉ dùng `PageHeader`; breadcrumb là việc
     của khung app, đặt hai chỗ sẽ ra hai dòng chồng nhau.
  3. Màn hình phụ nằm **trong** một route (làm quiz, làm bài học, xem chi tiết) không có URL
     riêng nên không tra được từ bản đồ — gọi `useBreadcrumbTail('Tên màn')` để nối thêm một
     cấp, hook tự gỡ khi rời màn. Chỉ một component được đặt tail tại một thời điểm; đừng gọi
     hook này ở cả component cha lẫn con.
- Breadcrumb nằm trên nền hệ thống nên chữ dùng bộ token `on-page*` và liên kết dùng
  `on-page-link`, không dùng `content*` (xem `docs/color-rules.md`).
- **Mọi chữ hiện trên giao diện phải đi qua `t()`** (`fe/src/shared/i18n/language.tsx`).
  Khoá dịch chính là **câu tiếng Việt**, không phải mã kiểu `common.logout`: đọc code thấy
  ngay chữ trên màn hình, và quên dịch thì câu đó hiện tiếng Việt chứ không hiện mã.
  - **Không nối chuỗi.** Chèn biến bằng chỗ trống: `t('Còn {n} XP nữa', { n: 20 })`. Câu ghép
    bằng `+` hoặc template literal thì không dịch được vì trật tự từ hai ngôn ngữ khác nhau.
  - **Câu trải nhiều dòng JSX vẫn là một khoá duy nhất** — đừng tách thành hai `t()`.
  - Nhãn nằm trong **bảng dữ liệu** (`labels.ts`, mục sidebar, bản đồ breadcrumb, mảng
    hằng số) giữ nguyên tiếng Việt tại chỗ khai báo và dịch ở **chỗ hiển thị**: `{t(item.label)}`.
    Thêm nhãn mới vào các bảng đó thì phải tự thêm bản dịch — script kiểm tra không quét được nhóm này.
  - Hàm thường (không phải component) không gọi hook được: **nhận `t` và `locale` qua tham số**
    (xem `timeAgo`, `formatDateTime`).
  - Định dạng ngày/số dùng `useLocale()`, **không hardcode `'vi-VN'`** — nếu không, giao diện
    tiếng Anh vẫn hiện ngày kiểu Việt.
  - Sau khi thêm chữ mới: `node fe/scripts/check-translations.mjs` (báo câu còn thiếu bản dịch).
  - Dữ liệu động (tên bài học, tên chủ đề, nội dung thông báo do BE sinh) **không** đưa qua `t()`.
- Logic tính streak là **domain logic, không phải utility** — chỉ định nghĩa một lần trong `shared/streak/`, `be` dùng để tính chính thức, `fe`/`mobile` dùng để hiển thị/preview. Không đặt trong `common/utils/` và không viết lại ở nơi khác.
- Thuật toán SRS (SM-2) chỉ định nghĩa một lần trong `shared/srs`, cả `be` (chấm điểm review) và `fe`/`mobile` (preview lịch ôn) cùng import.
- **Lịch gửi thông báo chỉ do `be/src/jobs` quyết định.** OneSignal chỉ đóng vai trò kênh gửi — không dùng tính năng tự lên lịch của OneSignal. Có hai nơi cùng lên lịch sẽ khiến user nhận trùng thông báo và rất khó truy nguyên.
- **Thông báo luôn lưu vào bảng `notifications` trước, push chỉ là kênh báo thêm.** Push có thể bị chặn hoặc bỏ lỡ; mở app lên vẫn phải thấy việc cần làm. Job gọi `notification.service.createNotification()` chứ không tự ghi bảng — chỉ một chỗ sinh thông báo.
- **Mọi thông báo tự động phải có `dedupeKey`** dạng `<TYPE>:<local_date>` (mục tiêu thì thêm `goalId`, lời nhắc học thì thêm `reminderId`). Cron chạy lại 15 phút một lần, không có khoá này thì user nhận cùng một lời nhắc nhiều lần trong ngày.
- **Một người đặt được NHIỀU mốc nhắc** (bảng `reminders`, tối đa `MAX_REMINDERS_PER_USER`), còn `notification_settings` chỉ giữ công tắc tổng và các loại cảnh báo — không còn cột giờ nhắc ở đó. Vì vậy khoá chống trùng của lời nhắc học **bắt buộc có `reminderId`**: đặt 8:00 và 20:00 là hai lời nhắc cố ý khác nhau trong cùng một ngày, thiếu id thì mốc thứ hai bị coi là trùng và im lặng. `@@unique([userId, timeOfDay])` chặn hai mốc cùng giờ.
- **Không nhắc người đã học hôm nay.** Job kiểm tra `ActivityLog` theo `local_date` trước khi tạo thông báo — nhắc người đang học đều là cách nhanh nhất khiến họ tắt thông báo.
  **Ngoại lệ duy nhất: giờ nhắc riêng của thói quen** (`habits.reminder_time`). Lời nhắc đó
  nói về MỘT việc người dùng tự đặt giờ, nên chỉ im khi **chính thói quen đó** đã check-in
  trong kỳ (tuần với `WEEKLY`, ngày với loại còn lại) — người ôn thẻ từ sáng vẫn phải được
  nhắc nghe podcast lúc tối. Thói quen tạm dừng không nhắc. Khoá chống trùng
  `DAILY_REMINDER:HABIT-<habitId>:<local_date>`: dùng chung loại `DAILY_REMINDER` để khỏi
  migrate enum, tiền tố `HABIT-` để không dẫm lên khoá của bảng `reminders`.
- Query param kiểu boolean **không dùng `z.coerce.boolean()`**: query string luôn là chuỗi và `Boolean('false') === true`, nên bộ lọc sẽ luôn bật. Dùng `z.preprocess` so khớp `'true'`/`'1'` (xem `booleanQuery` trong `shared/src/schemas/shop.schema.ts`).
- Mọi route `/admin/*` bắt buộc đi qua role-guard middleware.
- **Và ngược lại: module học tập chặn `requireRole(UserRole.USER)` ngay ở tầng router** —
  `rewards`, `shop`, `library`, `study`, `habits`, `goals`, `todos`, `statistics`, `ai`, `friends`, `chat`, cùng
  `/notifications/settings`. Ngoại lệ trong `shop`: đường ảnh vật phẩm cố ý công khai,
  vì thẻ `<img>` không gửi được token (xem mục Cửa hàng). Ẩn trên giao diện là chưa đủ: token admin gọi thẳng API vẫn
  điểm danh lấy xu hay ghi `ActivityLog` được. `/topics` giờ ngược lại — chỉ quản trị viên
  đọc, để soạn bộ "Hệ thống". Ngoại lệ cố ý mở cho cả hai vai trò: danh sách
  `/notifications` (quản trị viên vẫn nhận thông báo hệ thống trong chuông).
- Thay đổi schema DB luôn qua `prisma migrate dev`, không sửa tay trực tiếp trên MySQL.

## Quy tắc tái sử dụng code

- Trước khi viết mới một hàm/schema/enum, kiểm tra `shared/` xem đã có sẵn chưa.
- Bất kỳ logic nào dùng ở ≥ 2 app (`fe`+`be`, hoặc `be`+`mobile`) bắt buộc đưa vào `shared/`, không copy-paste giữa các app.
- `shared/` chỉ chứa: Zod schema validate, enum/constants nghiệp vụ (`GoalType`, `ActivityType`, `HabitFrequency`...), thuật toán SRS, type dùng chung. Không đặt UI component hay code đặc thù riêng 1 platform vào đây.
- Trong một module, ưu tiên gọi service có sẵn của module khác (ví dụ `activity-logs.service`) thay vì tự ghi trực tiếp vào DB, để tránh 2 chỗ cùng ghi log theo cách khác nhau.

## Quy tắc debug

- Mọi request BE có request-id (structured logger, ví dụ `pino`) để trace xuyên suốt `routes → controller → service`.
- Khi số liệu streak/thống kê sai, theo đúng thứ tự: (1) soi `ActivityLog` — bản ghi có được tạo không, `local_date` có đúng timezone user không; (2) nếu `ActivityLog` đúng mà `UserStreak` sai thì chạy `recompute-streak`; (3) tuyệt đối không sửa tay giá trị trong `UserStreak`.
- Bug liên quan tới ngày/streak: luôn kiểm tra `User.timezone` và cột `local_date` trước khi nghi ngờ logic tính toán — phần lớn lỗi loại này đến từ sai timezone, không phải sai thuật toán.
- Streak "tự nhiên còn" dù có ngày nghỉ: xem `streak_freezes` — rất có thể một vật phẩm đã bù ngày đó (job chạy 30 phút một lượt). Đây là hành vi đúng, không phải bug.
- Không nhận được xu: kiểm tra `coin_transactions` theo `dedupe_key` của ngày đó. Trùng khoá nghĩa là đã nhận rồi, API trả lỗi 409 chứ không cộng thêm lần nữa.
- Test đặt cạnh file nguồn trong cùng thư mục module (`*.test.ts`), không gom vào thư mục `tests/` tách biệt.
- FE: mỗi feature lớn (`study`, `community`...) có Error Boundary cục bộ, tránh lỗi 1 feature làm crash toàn app.
- Debug cron/notification: xem log riêng của `be/src/jobs`, không lẫn với log của module `notifications` (module này giữ **nội dung và lưu trữ** thông báo + cấu hình nhắc nhở, nhưng **không chứa lịch trình gửi**).
- Không nhận được nhắc nhở: kiểm tra theo thứ tự (1) `notification_settings.is_enabled` — công tắc tổng, tắt là im hết; (2) bảng `reminders`: có mốc nào `is_enabled` và `days_of_week` chứa thứ hôm nay không; (3) `User.timezone` — giờ nhắc tính theo giờ user, không phải giờ máy chủ; (4) hôm đó user đã có `ActivityLog` chưa (đã học thì hệ thống cố ý im lặng); (5) bảng `notifications` xem `dedupe_key` (`DAILY_REMINDER:<reminderId>:<local_date>`) của ngày đó đã tồn tại chưa. Nhắc riêng của thói quen thì khoá là `DAILY_REMINDER:HABIT-<habitId>:<local_date>`, và điều kiện im là thói quen đó đã check-in trong kỳ hoặc đang tạm dừng — không phải "đã học hôm nay".
- Mục tiêu "tự biến mất" khỏi trang Báo cáo hoặc thẻ tiến độ: xem `goals.status` và `goals.paused_at`. Chỉ `ACTIVE` không tạm dừng mới được đo; kết thúc (`POST /goals/:id/finish`) là chuyển hẳn sang `COMPLETED`/`ARCHIVED`, chốt `end_date` và không mở lại được. Mục tiêu `STREAK_TARGET` và chu kỳ `TOTAL` tự sang `COMPLETED` ngay khi đạt. Mục tiêu `TOTAL` không có hạn thì không bao giờ có trong Báo cáo.
- Thói quen tự động "không chịu xong" dù đã học: nó đếm `activity_logs` đúng loại `habits.auto_activity` theo `local_date` và so với `target_amount` — kiểm hai cột đó trước. Thói quen tự động không có dòng nào trong `habit_check_ins`, đó là đúng thiết kế.

## Quy tắc commit Git

Format bắt buộc:

```text
<Hành_động>_<Tên_module>_<Tên_tính_năng>_<Mô_tả_cập_nhật_ngắn>
```

- **`Hành_động`**: một trong `Them` (thêm mới), `Sua` (sửa lỗi), `Capnhat` (cập nhật/chỉnh sửa logic có sẵn), `Xoa` (xoá), `Taicautruc` (refactor), `Taillieu` (docs), `Kiemthu` (test).
- **`Tên_module`**: `<app>-<module>` theo đúng tên đã quy ước ở trên, vd `BE-Habits`, `FE-Flashcards`, `Shared-Srs`, `Mobile-Lessons`. Nếu đụng nhiều module, nối bằng dấu `+`: `BE-Habits+FE-Habits`.
- **`Tên_tính_năng`**: tên cụ thể của tính năng trong module đó, vd `CheckIn`, `TinhLichOn`, `ThongKeTuan` — không để trống, không viết chung chung như `Code`, `Logic`.
- **`Mô_tả_cập_nhật_ngắn`**: một câu ngắn gọn mô tả đã làm gì, viết thường có dấu, không lặp lại tên tính năng.

Ví dụ hợp lệ:

```text
Them_BE-Flashcards_TinhLichOn_Thêm API tính lịch ôn theo thuật toán SM-2
Sua_FE-Statistics_ThongKeTuan_Sửa sai lệch số liệu thống kê theo tuần
Taicautruc_Shared-Schemas_GoalSchema_Tách schema Goal ra khỏi schema Habit
Taillieu_Docs-Claude_QuyTacCommit_Bổ sung quy tắc commit git
```

Nguyên tắc bổ sung:

- Mỗi commit chỉ nên gói gọn trong **một tính năng**; nếu thay đổi không liên quan nhau, tách thành nhiều commit riêng.
- **Dự án chỉ có một nhánh `main`** — commit thẳng lên `main`, không tạo nhánh phụ và không mở PR. Đây là dự án một người làm, thêm nhánh chỉ tốn thêm thao tác merge mà không có ai review.
- Bù lại cho việc không có PR: mỗi commit phải tự nó **biên dịch và chạy được**. Khi một thay đổi trải trên nhiều commit, đừng để commit ở giữa gọi tới thứ chưa tồn tại — người sau `git checkout` vào đúng commit đó sẽ thấy code hỏng mà không hiểu vì sao.
- Trước khi commit, đảm bảo lint/test của đúng module đó đã pass (xem "Lệnh thường dùng" khi có). Commit có đụng chữ trên giao diện thì chạy thêm `pnpm --filter @enghabit/fe check:i18n`.

## Lệnh thường dùng

Chạy từ thư mục gốc:

| Lệnh | Tác dụng |
|---|---|
| `pnpm install` | Cài dependencies toàn workspace |
| `pnpm build:shared` | **Build `shared/` — bắt buộc chạy lại sau mỗi lần sửa `shared/`**, nếu không `be`/`fe` vẫn dùng bản cũ |
| `pnpm dev:be` | Chạy API dev (tsx watch) tại `http://localhost:4000` |
| `pnpm dev:fe` | Chạy web dev tại `http://localhost:5180` (proxy `/api` sang backend) |
| `pnpm test` | Test toàn workspace |
| `pnpm --filter @enghabit/shared test` | Chỉ test `shared` (streak, SM-2) |
| `pnpm --filter @enghabit/be typecheck` | Typecheck backend |
| `pnpm --filter @enghabit/fe check:colors` | **Soát chữ trên nền đặc dùng đúng token đi cặp** + bảng tương phản của mọi theme — chạy sau mỗi lần thêm nút/huy hiệu hoặc đổi màu (CI cũng chạy) |
| `pnpm --filter @enghabit/fe check:i18n` | **Soát câu chưa có bản dịch tiếng Anh** — chạy sau mỗi lần thêm chữ mới lên giao diện (CI cũng chạy lệnh này) |
| `pnpm db:migrate` | `prisma migrate dev` — tạo & áp migration |
| `pnpm db:seed` | Nạp dữ liệu mẫu (idempotent) |
| `pnpm --filter @enghabit/be db:seed-shop` | Nạp danh mục cửa hàng vào DB đang trỏ tới. Thường KHÔNG phải chạy tay: server tự nạp phần còn thiếu mỗi lần khởi động |
| `pnpm --filter @enghabit/be db:seed-chat` | Chỉ nạp bạn bè + cuộc trò chuyện mẫu (thêm cái còn thiếu, không đặt lại dữ liệu khác). Đăng nhập `user@enghabit.com` hoặc `mai.nguyen@enghabit.com` / A1234567 |
| `pnpm --filter @enghabit/be db:seed-demo` | Thêm dữ liệu demo cho mọi màn: 10 người học, 5 bộ "Hệ thống" + 20 bộ người học, bài cộng đồng, nhóm lớp, rồi giả lập ~60 ngày học (SRS, ActivityLog, xu, đăng nhập) cho mọi người học trừ `newbie`. Chạy lại không nhân đôi. `db:seed` cũng gọi |
| `pnpm db:studio` | Prisma Studio xem/sửa dữ liệu |
| `pnpm --filter @enghabit/be db:generate` | Generate lại Prisma Client sau khi sửa schema |
| `pnpm --filter @enghabit/be db:ai-index` | Đồng bộ kho tri thức của Trợ lý AI (`be/knowledge/`) vào bảng chỉ mục. Server cũng tự chạy lúc khởi động |
| `pnpm --filter @enghabit/be db:recompute-streak` | **Tính lại streak từ ActivityLog** khi số liệu sai (thêm `-- <userId>` để chạy cho 1 user) |

Chạy một test cụ thể: `pnpm --filter @enghabit/shared exec vitest run src/streak/streak.test.ts`
