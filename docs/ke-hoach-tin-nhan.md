# Tin nhắn giữa bạn bè (module `chat`)

Màn **Trò chuyện** (`/chat`): nhắn tin 1-1 thời gian thực giữa hai người học đã kết bạn, gửi kèm ảnh và tệp. Giao diện
theo bố cục Messenger: hộp thư bên trái, khung chat bên phải.

## 1. Phạm vi

Có:

- Nhắn tin 1-1, chỉ giữa hai tài khoản `USER` có `friendships.status = ACCEPTED`.
- Gửi kèm tối đa 3 tệp mỗi lần bấm gửi, mỗi tệp 900KB: ảnh JPG/PNG/WebP/GIF, PDF, TXT, Word, Excel,
  PowerPoint (`.docx/.xlsx/.pptx`). Dán ảnh từ bộ nhớ tạm vào ô soạn tin cũng được.
- Thời gian thực qua Socket.IO: tin mới, "đang soạn tin", "Đã xem", trạng thái trực tuyến.
- Số tin chưa đọc mỗi cuộc, huy hiệu trên sidebar (đếm số CUỘC có tin chưa đọc).
- Tải tin cũ khi cuộn lên đầu (30 tin một lần).
- Bảng thông tin bên phải khung chat: thông tin cơ bản của bạn bè, đổi nền khung chat, ảnh
  và tệp đã gửi, xoá cuộc trò chuyện ở phía mình. Cột hộp thư thu hẹp được thành dải avatar.

- Thao tác trên một tin, như Messenger: thả cảm xúc (6 loại), thu hồi tin của mình với mọi
  người, gỡ một tin bất kỳ ở phía mình.

Chưa có (cố ý, để làm sau): nhóm chat nhiều người, sửa tin, trả lời trích dẫn, chuyển tiếp,
thông báo đẩy khi có tin mới, chặn người dùng.

## 2. Dữ liệu

| Bảng | Vai trò |
|---|---|
| `chat_conversations` | Một cuộc 1-1. `pair_key` = `"<id nhỏ>:<id lớn>"`, unique — mỗi cặp một cuộc. `background` là nền khung chat, CHUNG cho hai người |
| `chat_members` | Hai dòng mỗi cuộc, giữ `last_read_message_id` và `cleared_up_to_message_id` RIÊNG của từng người |
| `chat_messages` | Tin nhắn. `body` là văn bản thuần, rỗng được nếu tin chỉ có tệp |
| `chat_attachments` | Tệp, blob `MEDIUMBLOB` như `post_attachments` |
| `chat_message_reactions` | Cảm xúc. Khoá chính `(message_id, user_id)`: mỗi người một cảm xúc mỗi tin |
| `chat_message_hides` | Tin một người đã "gỡ ở phía bạn". Khoá chính `(message_id, user_id)` |

Không có cột "tin cuối"/"giờ tin cuối" trên cuộc trò chuyện. Hộp thư tính thẳng từ
`chat_messages` mỗi lần đọc (4 truy vấn cho cả hộp thư, không truy vấn theo từng cuộc), cùng
nguyên tắc với thống kê tính từ `ActivityLog`: lưu thêm cột là thêm nguồn số liệu thứ hai.

Số chưa đọc = số tin của NGƯỜI KIA có `id > last_read_message_id` của mình.
`last_read_message_id` chỉ tăng. Câu `UPDATE` có điều kiện `< messageId`, nên hai tab gửi
lệnh lệch thứ tự không kéo nó lùi lại. Gửi tin cũng đặt nó bằng id tin vừa gửi: đã trả lời
thì coi như đã đọc.

Cuộc trò chuyện được tạo lúc gửi tin đầu tiên (`ensureConversation`). Hai người nhắn cho
nhau lần đầu cùng lúc thì unique `pair_key` chặn bản thứ hai. Bên thua bắt lỗi P2002 rồi
đọc lại bản bên thắng đã tạo.

### Xoá cuộc trò chuyện ở phía mình

Xoá không xoá dòng nào trong `chat_messages`. Nó đặt `cleared_up_to_message_id` của MÌNH
bằng id tin cuối, và đặt luôn `last_read_message_id` bằng id đó. Từ đó mọi lối đọc chỉ lấy
tin có `id > cleared_up_to_message_id`: hộp thư, trang tin, danh sách ảnh và tệp, và tải
tệp (tệp của tin đã xoá trả 404). Người kia giữ nguyên lịch sử của họ. Xoá dòng thật thì
xoá luôn ở phía người kia, như vậy là một người tự ý xoá dữ liệu của người khác.

Cuộc đã xoá biến khỏi hộp thư cho tới khi có tin mới. Cột chỉ tăng, như `last_read_message_id`.

### Thao tác trên một tin

Ba thao tác, chép đúng cách Messenger làm:

| Thao tác | Ai làm được | Ai thấy thay đổi | Ghi gì |
|---|---|---|---|
| Thả cảm xúc | hai người, khi còn là bạn bè | cả hai | upsert `chat_message_reactions`; bấm lại đúng cảm xúc đang có là gỡ |
| Thu hồi | chỉ người gửi, mọi lúc, kể cả khi đã huỷ kết bạn | cả hai | `body = ''`, `unsent_at`, xoá hẳn tệp và cảm xúc |
| Gỡ ở phía bạn | ai cũng gỡ được tin bất kỳ mình đang thấy | chỉ mình | thêm dòng `chat_message_hides` |

- **Cảm xúc lưu KHOÁ** (`love`, `haha`, `wow`, `sad`, `angry`, `like` trong `CHAT_REACTIONS`),
  không lưu emoji. Collation `utf8mb4_unicode_ci` coi nhiều emoji khác nhau là bằng nhau, và
  ❤️ là hai điểm mã. Emoji để vẽ nằm ở `CHAT_REACTION_EMOJI`.
- **Thu hồi xoá thật nội dung.** Giữ tệp dưới DB mà chỉ giấu trên giao diện thì không phải
  thu hồi. Dòng tin ở lại để vẽ "… đã thu hồi một tin nhắn" đúng chỗ, và để phân trang theo
  id không bị lệch. Tin đã thu hồi không thả cảm xúc được (400). Thu hồi hai lần không lỗi.
- **Gỡ ở phía bạn là bảng riêng**, không phải cột trên tin, vì hai người gỡ độc lập. Mọi lối
  đọc tin gắn `notHiddenBy(viewerId)`: hộp thư (tin cuối, số chưa đọc), trang tin, ảnh và tệp,
  tải tệp. Thao tác trên tin đã gỡ trả 404 như tin không tồn tại, kể cả gỡ lần hai.
- Quyền của mọi thao tác trên một tin đi qua `resolveMessage`, rồi tới `resolveAccess`. Tin
  nằm trước mốc "xoá cuộc trò chuyện" cũng là 404.

### Nền khung chat

`chat_conversations.background` là một khoá trong `CHAT_BACKGROUNDS` (`shared/chat`), mặc
định `default`. Đổi nền cần quyền GỬI (còn là bạn bè), vì nó đổi giao diện của người kia.
Lưu khoá, không lưu mã màu: FE đổi khoá thành class token (`chat.backgrounds.ts`), nên nền
đổi theo theme và chế độ tối. Lưu mã màu thì chữ trong bong bóng hỏng tương phản ở theme khác.

## 3. Quyền truy cập

Một chỗ duy nhất quyết định: `resolveAccess` trong `chat.service.ts`.

- **Đọc** khi đã là thành viên cuộc, hoặc khi đang là bạn bè (cuộc chưa có tin).
- **Gửi** khi đang là bạn bè và người kia còn `ACTIVE`.
- Ngoài ra trả **404**, kể cả với tệp. Trả 403 là xác nhận cho người dò rằng id có thật.
  Ngoại lệ: gửi tin cho người chưa kết bạn trả 403 "Chỉ nhắn tin được với người đã kết bạn",
  vì người gửi cần biết lý do để đi kết bạn.
- **Huỷ kết bạn không xoá lịch sử.** Như Messenger: vẫn đọc được, ô soạn tin khoá kèm lời
  nhắn "Hai bạn không còn là bạn bè". Kết bạn lại là nhắn tiếp trong cùng cuộc.
- Router chặn `requireRole(USER)`. Quản trị viên không có bạn bè nên không có tin nhắn.

Cuộc trò chuyện gọi theo **id người kia** (`/chat/users/:userId`, `/chat/:userId` ở FE),
không theo id cuộc. Mỗi cặp chỉ có một cuộc, và nút "Nhắn tin" ở trang Bạn bè chỉ biết người.

## 4. API

| Method | Đường dẫn | Việc |
|---|---|---|
| GET | `/chat/conversations` | Hộp thư: người kia, tin cuối, số chưa đọc, người kia đã đọc tới đâu |
| GET | `/chat/users/:userId` | Đầu khung chat: người kia, `canSend`, `peerLastReadMessageId` |
| GET | `/chat/users/:userId/messages?before=` | Một trang 30 tin, cũ → mới, kèm `hasMore` |
| POST | `/chat/users/:userId/messages` | Gửi `{ body, attachments: [{ fileName, dataUrl }] }`, trả MẢNG tin (xem dưới) |
| POST | `/chat/users/:userId/read` | Đánh dấu đã đọc tới `{ messageId }` |
| GET | `/chat/users/:userId/files?kind=image\|file` | 60 ảnh HOẶC 60 tệp mới nhất của cuộc (tab Ảnh / Tệp), sau mốc đã xoá |
| PUT | `/chat/users/:userId/background` | Đổi nền `{ background }`, cần quyền gửi |
| PUT | `/chat/messages/:messageId/reaction` | Thả hoặc đổi cảm xúc `{ reaction }`, trả danh sách mới |
| DELETE | `/chat/messages/:messageId/reaction` | Gỡ cảm xúc của mình, trả danh sách mới |
| POST | `/chat/messages/:messageId/unsend` | Thu hồi tin của mình với cả hai người |
| POST | `/chat/messages/:messageId/hide` | Gỡ tin ở phía mình |
| POST | `/chat/users/:userId/clear` | Xoá cuộc trò chuyện ở phía mình |
| GET | `/chat/attachments/:id` | Tải tệp (cần token, chỉ hai người trong cuộc) |

**Mỗi tệp thành một tin riêng, chữ là tin cuối.** Gắn ba ảnh kèm một câu rồi bấm gửi là
bốn tin, như Messenger. Nhờ vậy thả cảm xúc, thu hồi, gỡ được TỪNG ảnh; gộp chung một tin
thì muốn bỏ một ảnh phải thu hồi cả cụm. Cả loạt ghi trong một transaction: hoặc đủ, hoặc
không tin nào, để "Thử lại" không gửi trùng nửa đầu. Tin cũ gửi trước khi tách vẫn có thể
mang nhiều tệp; giao diện vẫn vẽ được chúng.

Nhánh `/api/v1/chat` có trần JSON 5MB như `/community`: 3 tệp × 900KB × 1,34 do base64.
Mọi luật kiểm (độ dài, số tệp, danh sách trắng) nằm ở `shared/chat` và `shared/schemas/chat.schema.ts`.
FE và BE dùng cùng một bộ luật đó.

## 5. Thời gian thực

### Kiến trúc

- Máy chủ: `be/src/lib/realtime.ts`, Socket.IO gắn vào cùng HTTP server và cùng cổng với
  API (đường `/socket.io`). Vite chỉ cần proxy thêm một đường.
- Mỗi người một phòng `user:<id>`. Một người mở ba tab là ba socket cùng phòng.
- **Socket chỉ để đẩy, không để ghi.** Gửi tin đi qua REST để dùng lại đủ lớp kiểm tra
  (token, cờ tính năng, Zod, trần dung lượng). Ghi DB xong service mới `emitToUser`. Chỉ
  "đang soạn tin" đi thẳng qua socket vì nó không ghi gì. Nó vẫn được kiểm: đúng dạng, người
  học, cờ CHAT bật, hai người còn là bạn.
- Nguồn sự thật luôn là bảng `chat_messages`. Mất kết nối thì FE tải lại toàn bộ cache
  `['chat']` khi nối lại. Tin gửi trong lúc rớt mạng không bị mất, chỉ đến muộn.

### Xác thực socket

- Token gửi trong `auth` lúc bắt tay, không gửi trên query string. Query string nằm lại
  trong log của proxy.
- Máy chủ kiểm JWT rồi kiểm thêm `users.status = ACTIVE` dưới DB. Access token còn hạn
  15 phút sau khi tài khoản bị khoá.
- Khoá hoặc xoá tài khoản ở `/admin/users` gọi `disconnectUser`, cắt ngay mọi socket đang mở.
- FE truyền token bằng HÀM `auth`. Socket.IO gọi lại hàm đó mỗi lần nối lại, nên luôn lấy
  token mới nhất. Bị từ chối `UNAUTHORIZED` thì FE refresh rồi nối lại, tối đa 2 lần.

### Sự kiện

| Sự kiện | Chiều | Payload |
|---|---|---|
| `chat:message` | máy chủ → cả hai người (mọi tab) | `{ peerId, message }`, `peerId` theo góc nhìn người nhận |
| `chat:read` | máy chủ → cả hai người | `{ peerId, readerId, messageId }` |
| `chat:typing` | client → máy chủ → người kia | gửi `{ toUserId, typing }`, nhận `{ peerId, typing }` |
| `chat:background` | máy chủ → cả hai người | `{ peerId, background }` |
| `chat:cleared` | máy chủ → các tab của người xoá | `{ peerId }`; người kia chỉ nhận `chat:read` |
| `chat:reaction` | máy chủ → cả hai người | `{ peerId, messageId, reactions }`, ĐỦ danh sách mới chứ không phải phần chênh |
| `chat:unsent` | máy chủ → cả hai người | `{ peerId, messageId }` |
| `chat:hidden` | máy chủ → các tab của người gỡ | `{ peerId, messageId }` |
| `presence` | máy chủ → bạn bè | `{ userId, online }`, chỉ bạn bè được biết |

"Đang soạn tin" gửi lại mỗi 2,5 giây khi còn gõ. Bên nhận tự tắt chỉ báo sau 6 giây không
nghe thêm gì, vì tab bên gửi bị đóng ngang thì sự kiện "ngừng gõ" không bao giờ tới.

### Giới hạn đã biết

Trạng thái trực tuyến nằm trong bộ nhớ tiến trình. Cách này đúng với một máy chủ (cách chạy hiện tại).
Chạy nhiều bản thì phải gắn `@socket.io/redis-adapter`, nếu không người nối vào máy A sẽ
không nhận tin đẩy từ máy B.

## 6. Frontend

- `ChatRealtime` gắn MỘT lần trong `AppLayout`, không gắn trong trang `/chat`. Tin mới phải
  làm sáng huy hiệu sidebar cả khi người dùng đang ở trang khác. Nó chỉ mở socket với người
  học, và chỉ khi cờ CHAT chắc chắn bật (`useFeatureQueryEnabled`).
- Sự kiện socket sửa thẳng vào cache react-query (`applyIncomingMessage`, `applyRead`), không
  giữ state riêng. Hộp thư, khung chat và huy hiệu sidebar đọc chung khoá `chatKeys`.
  Sidebar dùng chung khoá `['chat','conversations']` với hộp thư nên không tốn request riêng.
- Tin của mình và tin socket đẩy về có thể là CÙNG một tin, vì socket đẩy cả về tab người
  gửi. Cache lọc trùng theo id.
- Trực tuyến và đang soạn tin nằm trong store `useChatLive` (zustand). Không request nào trả
  về chúng, nên chúng không thuộc cache react-query.
- Gửi tin hiện ngay bong bóng mờ "Đang gửi…", đã TÁCH sẵn như máy chủ sẽ tách: mỗi tệp một
  ô (ảnh xem trước bằng data URL trong máy), chữ là ô cuối. Dòng trạng thái và nút Thử lại
  vẫn chung cho cả loạt, vì máy chủ ghi cả loạt trong một transaction. Gửi hỏng thì hiện "Chưa gửi được" với hai nút
  Thử lại và Bỏ. Bị từ chối 403 (vừa bị huỷ kết bạn) thì tải lại đầu khung chat để khoá ô
  soạn tin.
- "Đã đọc" chỉ gửi khi tab đang hiện (`visibilityState`). Tin tới lúc người dùng ở tab khác
  phải còn là "chưa đọc".
- Ảnh và tệp tải bằng `apiClient` (Blob → object URL), vì endpoint cần token. Blob URL được
  thu hồi khi rời khung chat.
- Trình duyệt không biết kiểu tệp (`.docx` trên Windows không cài Office ra `type` rỗng) thì
  FE đoán theo đuôi (`guessChatMimeType`). Máy chủ vẫn kiểm lại bằng danh sách trắng.
- Dev: `vite.config.ts` proxy `/socket.io` với `ws: true`. Thiếu `ws` thì socket kẹt ở
  long-polling: tin vẫn tới nhưng chậm. **Đổi `vite.config.ts` xong phải khởi động lại
  `pnpm dev:fe`.**
- Cột hộp thư thu hẹp thành dải avatar 76px (chấm báo chưa đọc, tên ở `title`). Lựa chọn
  nhớ trong localStorage `enghabit-chat-list-collapsed`, chỉ áp từ `md`. Màn hẹp vẫn là một
  cột hộp thư hoặc một khung chat.
- Mục "Ảnh và tệp" của bảng thông tin có hai tab Ảnh và Tệp. Mỗi tab một request riêng
  (`kind`), lọc ngay dưới DB: lọc sau khi lấy 60 dòng chung thì cuộc nhiều ảnh có tab Tệp trống
  dù vẫn còn tệp cũ hơn. Chỉ tab đang mở mới tải.
- Bảng thông tin mở bằng nút "…" ở góc phải đầu khung chat. Từ `xl` nó là cột thứ ba, đóng
  mở nhớ trong `enghabit-chat-info-open`. Dưới `xl` nó phủ lên khung chat và không nhớ, đổi
  người là đóng. Nếu nhớ thì mỗi lần mở chat bảng đều che hết tin nhắn.
- Đổi nền sửa cache lạc quan rồi chờ socket xác nhận. Trên nền màu, mốc giờ, "Đã xem" và lời
  giới thiệu nằm trong viên `bg-surface/85` để giữ tương phản của chữ `content*`.
- Nút thao tác nằm cạnh bong bóng (phía giữa khung chat), hiện khi rê chuột hoặc focus vào
  tin. Màn cảm ứng: khối tin có `tabIndex={-1}`, chạm vào là focus nên nút hiện ra. Bảng chọn
  cảm xúc và menu mở về phía giữa khung để không tràn mép.
- Thả cảm xúc sửa cache lạc quan (`useReact`), máy chủ trả danh sách chuẩn thì ghi đè. Thu
  hồi và gỡ hỏi xác nhận bằng `useConfirm` rồi mới gọi API.
- Đặt `VITE_API_URL` (trang và API khác gốc): socket nối thẳng tới `VITE_API_URL` (`REALTIME_URL` trong `config.ts`). CORS
  của socket dùng chung `CORS_ORIGIN` với API.

## 7. Những thứ KHÔNG làm, và lý do

- **Không ghi `ActivityLog`.** Nhắn tin không phải hoạt động học. Nếu ghi, một câu "hi" là
  đủ giữ chuỗi ngày học.
- **Không tạo bản ghi `notifications` cho mỗi tin.** Chuông thông báo dành cho việc hệ
  thống muốn người học làm. Tin nhắn có huy hiệu riêng trên sidebar, như Messenger tách tin
  nhắn khỏi thông báo. Nếu sau này cần đẩy thông báo khi người nhận offline, phải gộp theo
  cuộc kèm `dedupeKey`, nếu không 30 tin là 30 thông báo.
- **Không có cờ riêng cho tệp đính kèm.** Tệp đi qua đúng luật của `shared/attachment`
  (900KB, không SVG/HTML, chặn bởi `max_allowed_packet` của MySQL).

## 8. Cờ tính năng

`FeatureKey.CHAT` ("Trò chuyện") `dependsOn: [FRIENDS]`: tắt Bạn bè là Trò chuyện tắt theo.
Tắt Trò chuyện không xoá gì. Bật lại là thấy lại nguyên lịch sử.

## 9. Dữ liệu thử

`pnpm --filter @enghabit/be db:seed-chat` (seed đầy đủ cũng gọi phần này). Nó chỉ thêm cái
còn thiếu, không đặt lại dữ liệu khác:

- 4 tài khoản mới (`mai.nguyen`, `khoa.hoang`, `thao.dang`, `quang.ly` @enghabit.com,
  mật khẩu A1234567).
- 9 quan hệ bạn bè và 2 lời mời đang chờ.
- 5 cuộc trò chuyện có đủ trạng thái: chưa đọc, đã xem, chưa xem, có ảnh, có tệp, và một
  cuộc dài hơn 30 tin để thử tải tin cũ.

Bố cục chi tiết ghi ở đầu `be/prisma/seed-data/chat.ts`.
