# 15. Trò chuyện

> **Màn hình:** `/chat`, `/chat/:userId`; huy hiệu tin chưa đọc trên sidebar · **Module BE:** `chat`
> + `be/src/lib/realtime.ts` · **Cờ tính năng:** `CHAT` (phụ thuộc `FRIENDS`) · **Ai dùng:** người học ·
> **Đặc tả sâu:** `docs/ke-hoach-tin-nhan.md`

## 1. Mục đích

Nhắn tin 1-1 **thời gian thực** giữa bạn bè, giao diện kiểu Messenger: gửi kèm ảnh và tệp, thả cảm
xúc, thu hồi tin, thấy "đang soạn tin", "Đã xem" và ai đang trực tuyến.

## 2. Nghiệp vụ và logic

### 2.1 Quyền

- **Gửi cần đang là bạn bè; đọc chỉ cần là thành viên cuộc.** Huỷ kết bạn không xoá lịch sử, chỉ
  khoá ô soạn tin.
- Quyền nằm ở **một chỗ**: `resolveAccess` trong `chat.service.ts`. Không có quyền → 404, kể cả tải tệp.
- Mỗi cặp người một cuộc (`pair_key` unique). Cuộc được tạo lúc gửi tin đầu tiên; hai người nhắn
  lần đầu cùng lúc thì bên thua bắt lỗi trùng và đọc lại bản bên thắng.

### 2.2 Tin nhắn

| Việc | Quy tắc |
| --- | --- |
| Gửi | Tối đa 3 tệp mỗi lần, mỗi tệp 900 KB: ảnh JPG/PNG/WebP/GIF, PDF, TXT, Word, Excel, PowerPoint. Dán ảnh từ bộ nhớ tạm được. Backend kiểm lại bằng danh sách trắng; tách mỗi tệp thành một tin, chữ là tin cuối, ghi cả loạt trong một transaction |
| Tải tin cũ | 30 tin một lần khi cuộn lên đầu |
| Chưa đọc | Số tin của **người kia** có `id > last_read_message_id` của mình. Mốc đọc **chỉ tăng** (câu `UPDATE ... WHERE < messageId`). Gửi tin cũng coi là đã đọc. "Đã đọc" chỉ gửi khi tab đang hiện |
| Hộp thư | **Không có cột "tin cuối", không bảng đếm chưa đọc** — tính từ `chat_messages` mỗi lần đọc (4 truy vấn cho cả hộp thư). Huy hiệu sidebar = số **cuộc** có tin chưa đọc |
| Cảm xúc | 6 loại, mỗi người một cảm xúc mỗi tin. Lưu **khoá** (`CHAT_REACTIONS`), không lưu emoji (collation coi nhiều emoji là bằng nhau) |
| Thu hồi | Chỉ tin của mình, với mọi người: xoá **thật** nội dung, tệp, cảm xúc; dòng tin ở lại làm chỗ "đã thu hồi" |
| Gỡ ở phía bạn | Ẩn một tin bất kỳ chỉ với mình (`chat_message_hides`) |
| Xoá cuộc trò chuyện | Chỉ ở phía mình: đặt `cleared_up_to_message_id` (chỉ tăng), không xoá dòng tin. Mọi lối đọc lọc `id > cleared_up_to_message_id` |
| Nền khung chat | **Chung** cho hai người, lưu khoá `CHAT_BACKGROUNDS`, không lưu mã màu |
| Không ghi | Không ghi `activity_logs`, không tạo `notifications` cho từng tin |

### 2.3 Thời gian thực

- **Socket chỉ để đẩy, không để ghi.** Gửi tin đi qua REST (token, cờ, Zod, trần 5 MB); ghi DB xong
  service mới `emitToUser` tới phòng `user:<id>` của cả hai người (mọi tab).
- Riêng "đang soạn tin" đi thẳng qua socket vì không ghi gì — vẫn kiểm dạng dữ liệu, cờ `CHAT` và
  còn là bạn. Gửi lại mỗi 2,5 giây khi còn gõ; bên nhận tự tắt sau 6 giây.
- Socket xác thực bằng `auth` lúc bắt tay (không qua query string), kiểm thêm `users.status` dưới DB.
  Khoá/xoá tài khoản gọi `disconnectUser`.
- Trạng thái trực tuyến nằm trong bộ nhớ tiến trình, chỉ bạn bè được biết. Chạy nhiều bản server thì
  phải gắn Redis adapter.

| Sự kiện | Chiều | Nội dung |
| --- | --- | --- |
| `chat:message` | server → hai người | Tin mới |
| `chat:read` | server → hai người | Ai đã đọc tới tin nào |
| `chat:typing` | client → server → người kia | Đang soạn tin |
| `chat:background` | server → hai người | Đổi nền |
| `chat:cleared` | server → các tab của người xoá | Đã xoá cuộc ở phía mình |
| `chat:reaction` | server → hai người | Danh sách cảm xúc mới đầy đủ |
| `chat:unsent`, `chat:hidden` | server → hai người / người gỡ | Thu hồi / gỡ |
| `presence` | server → bạn bè | Trực tuyến hay không |

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `chat_conversations` | Một cuộc 1-1: `pair_key` unique, `background` |
| `chat_members` | Hai dòng mỗi cuộc: `last_read_message_id`, `cleared_up_to_message_id` riêng từng người |
| `chat_messages` | Tin: `sender_id`, `body` (văn bản thuần, rỗng được nếu chỉ có tệp), mốc thu hồi |
| `chat_attachments` | Tệp (blob `MEDIUMBLOB`), tên, kiểu, kích thước |
| `chat_message_reactions` | Khoá chính `(message_id, user_id)` |
| `chat_message_hides` | Khoá chính `(message_id, user_id)` |
| `friendships` | Đọc: còn là bạn không |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /chat/conversations` | Hộp thư: mỗi cuộc kèm người kia, tin cuối, số chưa đọc |
| `GET /chat/users/:userId` | Đầu khung chat: thông tin người kia, còn là bạn không, nền, mốc đã đọc |
| `GET /chat/users/:userId/messages?before=` | Một trang tin (30) |
| `POST /chat/users/:userId/messages` | Gửi tin (chữ + tối đa 3 tệp data URL) |
| `POST /chat/users/:userId/read` | Đánh dấu đã đọc tới một tin |
| `GET /chat/users/:userId/files?kind=` | Ảnh hoặc tệp đã gửi (bảng thông tin) |
| `PUT /chat/users/:userId/background` | Đổi nền |
| `POST /chat/users/:userId/clear` | Xoá cuộc ở phía mình |
| `PUT` / `DELETE /chat/messages/:messageId/reaction` | Thả / bỏ cảm xúc |
| `POST /chat/messages/:messageId/unsend` | Thu hồi |
| `POST /chat/messages/:messageId/hide` | Gỡ ở phía mình |
| `GET /chat/attachments/:id` | Tải tệp (cần token, kiểm quyền) |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/chat/chat.routes.ts` | Endpoint `/chat/*`, `requireRole(USER)`, validate Zod (trần body 5 MB đặt ở `app.ts`) |
| `be/src/modules/chat/chat.controller.ts` | `conversations`, `thread`, `messages`, `send`, `read`, `sharedFiles`, `background`, `clear`, `react`, `unreact`, `unsend`, `hide`, `attachment` |
| `be/src/modules/chat/chat.service.ts` | Toàn bộ nghiệp vụ: `resolveAccess`, `ensureConversation`, hộp thư tính tại chỗ, phân trang tin, gửi (kiểm tệp, transaction, đẩy socket), đánh dấu đọc (chỉ tăng), nền, xoá ở phía mình, cảm xúc, thu hồi, gỡ, đọc tệp; `areFriends`, `friendIdsOf` |
| `be/src/modules/chat/chat.socket.ts` | `registerChatSocket`: nhận `chat:typing` (kiểm cờ, kiểm bạn bè), báo trực tuyến cho bạn bè |
| `be/src/lib/realtime.ts` | Lớp Socket.IO dùng chung: xác thực bắt tay, phòng `user:<id>`, `emitToUser`, `isOnline`, `disconnectUser`, sự kiện trực tuyến |
| `be/prisma/seed-chat.ts` | Lệnh `db:seed-chat`: nạp bạn bè + cuộc trò chuyện mẫu |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/chat/components/ChatPage.tsx` | Trang Trò chuyện: cột hộp thư + khung chat + bảng thông tin; màn hẹp chỉ hiện một cột |
| `fe/src/features/chat/components/ConversationList.tsx` | Hộp thư: tìm, chấm chưa đọc, trực tuyến; thu hẹp thành dải avatar 76 px (nhớ trong localStorage) |
| `fe/src/features/chat/components/ChatThread.tsx` | Khung chat: tải tin cũ khi cuộn lên, nhóm tin theo người và thời gian, "Đã xem", "đang soạn tin", gửi "đã đọc" khi tab đang hiện |
| `fe/src/features/chat/components/MessageComposer.tsx` | Ô soạn: chữ, đính kèm, dán ảnh, phát sự kiện đang gõ; khoá khi không còn là bạn |
| `fe/src/features/chat/components/MessageActions.tsx` | Nút cạnh bong bóng: bảng cảm xúc, menu Thu hồi / Gỡ (hỏi xác nhận bằng `useConfirm`) |
| `fe/src/features/chat/components/ChatAttachments.tsx` | Hiện ảnh và tệp trong tin (tải Blob kèm token, thu hồi object URL khi rời) |
| `fe/src/features/chat/components/ChatInfoPanel.tsx` | Bảng thông tin: hồ sơ bạn, đổi nền, tab Ảnh / Tệp đã gửi, xoá cuộc ở phía mình |
| `fe/src/features/chat/components/PeerAvatar.tsx` | Avatar kèm chấm trực tuyến |
| `fe/src/features/chat/chat.api.ts` | Hàm gọi `/chat/*` |
| `fe/src/features/chat/chat.hooks.ts` | `chatKeys`; `useConversations`, `unreadConversationCount` (huy hiệu sidebar), `useChatThread`, `useChatMessages` (cuộn vô hạn), `useSendMessage` (bong bóng "Đang gửi…", Thử lại / Bỏ), `useMarkRead`, `useReact` (sửa cache lạc quan), `useUnsendMessage`, `useHideMessage`, `useSetBackground`, `useClearConversation`, `useSharedFiles`; các hàm `apply*` sửa cache khi có sự kiện socket; store Zustand `useChatLive` (trực tuyến, đang soạn) |
| `fe/src/features/chat/chat.realtime.ts` | `ChatRealtime` — gắn **một lần** ở `AppLayout`, mở socket (chỉ người học, chỉ khi cờ `CHAT` chắc chắn bật), nghe sự kiện và sửa thẳng cache; mất kết nối thì tải lại cache khi nối lại; `emitTyping` |
| `fe/src/features/chat/chat.display.ts` | `layoutMessages` — gom bong bóng liên tiếp, chèn mốc thời gian; định dạng giờ |
| `fe/src/features/chat/chat.layout.ts` | `useStoredFlag` (nhớ trạng thái thu gọn trong localStorage), `useMediaQuery` |
| `fe/src/features/chat/chat.backgrounds.ts` | Bảng khoá nền → lớp CSS theo token màu |
| `fe/src/shared/lib/realtime.ts` | Một kết nối Socket.IO cho cả tab; token truyền bằng hàm `auth` để lần nối lại dùng token mới |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/chat/chat.ts` | Giới hạn (độ dài tin, số tệp, `CHAT_PAGE_SIZE`), nhịp đang gõ, danh sách kiểu tệp, `guessChatMimeType` (đoán theo đuôi khi trình duyệt không biết), `CHAT_BACKGROUNDS`, `CHAT_REACTIONS` + emoji, tên sự kiện `ChatEvent` |
| `shared/src/schemas/chat.schema.ts` | Schema gửi tin, đọc, nền, cảm xúc, query trang/tệp; kiểu `ChatMessage`, `ChatConversationSummary`, `ChatThreadInfo`, `ChatSharedFile` |
| `shared/src/attachment/attachment.ts` | `parseAttachmentDataUrl`, `sanitizeFileName` dùng chung với Cộng đồng |

## 8. Luồng lấy dữ liệu — gửi một tin

```mermaid
sequenceDiagram
    autonumber
    participant A as Người gửi (tab)
    participant BE as chat.service
    participant DB as MySQL
    participant S as Socket.IO
    participant B as Người nhận (mọi tab)
    A->>A: Hiện bong bóng mờ "Đang gửi…"
    A->>BE: POST /chat/users/:id/messages
    BE->>BE: resolveAccess + còn là bạn + kiểm tệp
    BE->>DB: Transaction: tạo cuộc nếu chưa có, ghi tin + tệp, cập nhật mốc đọc của người gửi
    BE->>S: emitToUser(người gửi), emitToUser(người nhận) — chat:message
    BE-->>A: Danh sách tin vừa ghi
    S-->>B: chat:message → applyIncomingMessage sửa cache (lọc trùng theo id)
    S-->>A: chat:message (trùng) → bị lọc
```

## 9. Liên quan

Điều kiện bạn bè ở [14](14-ban-be.md). Khoá tài khoản ở [21](21-quan-tri-he-thong.md) cắt socket ngay.
