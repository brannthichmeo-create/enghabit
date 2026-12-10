# 16. Cộng đồng

> **Màn hình:** `/community`; đồng thời là **bảng tin của mọi nhóm lớp** (tab Bảng tin ở `/groups/:id`) ·
> **Module BE:** `community` · **Cờ tính năng:** `COMMUNITY` (quản trị viên đi qua dù cờ tắt —
> `adminBypass`) · **Ai dùng:** người học; quản trị viên kiểm duyệt ·
> **Đặc tả sâu:** `docs/logic-nghiep-vu/community.md`

## 1. Mục đích

Diễn đàn hỏi đáp chung: đăng bài kèm tệp, bình luận, thả tim. Bài của nhóm lớp **dùng lại đúng module
này** (không có bảng bài viết thứ hai), nên tệp đính kèm, bình luận, thả tim chỉ có một bản triển khai.
Ranh giới giữa hai không gian là cột `posts.group_id`.

## 2. Nghiệp vụ và logic

### 2.1 Bài chung và bài nhóm

- `group_id` null = bài **chung**; có giá trị = bài **nội bộ nhóm**.
- `listPosts` lọc `group_id = query.groupId ?? null` — dòng duy nhất giữ bài nhóm không lọt ra diễn đàn.
- Bài nhóm kiểm **tư cách thành viên ở cả năm lối vào**: danh sách, chi tiết, bình luận, thả tim, **tải
  tệp đính kèm**. Không phải thành viên → 404 (người ngoài không dò được id nhóm riêng tư). Thiếu một
  lối là rò rỉ nội dung nhóm.

### 2.2 Quy tắc

| Việc | Quy tắc |
| --- | --- |
| Danh sách | Lọc cộng dồn: bài của tôi, bài đã thích, có tệp, chưa ai trả lời, tìm theo tiêu đề/nội dung. Sắp mới nhất hoặc nhiều tim nhất (luôn có khoá phụ `id` để phân trang ổn định). Kèm cấp độ tác giả và khung viền — **một truy vấn mỗi loại cho cả trang** |
| Đăng bài | Nội dung **văn bản thuần**. Tối đa **3 tệp**, mỗi tệp **900 KB**: JPEG, PNG, WebP, GIF, PDF, TXT. BE kiểm lại, làm sạch tên tệp. Ghi bài rồi ghi **từng tệp một** (gộp một câu INSERT vượt `max_allowed_packet` 1 MB của MySQL) |
| Bình luận | Phẳng, không lồng nhau |
| Thả tim | **Đảo trạng thái**; trùng unique coi như thành công |
| Xoá | Tác giả hoặc **quản trị viên**. Quản trị viên xoá bài/bình luận **của người khác** thì ghi nhật ký thao tác (`POST_DELETED`, `COMMENT_DELETED`); tự xoá của mình thì không |
| Tải tệp | Chỗ **duy nhất** đọc cột `data`; `Content-Type` lấy từ giá trị đã lưu (đã qua danh sách trắng), không bao giờ từ client. FE tải bằng fetch kèm token |

### 2.3 Đề cập `@` (chỉ trong nhóm)

1. **Backend tự tách** người được nhắc từ nội dung bằng `matchMentions` của `shared/mention` — cùng
   hàm FE dùng cho ô gợi ý. Không nhận danh sách từ FE (nhận thì gọi thẳng API nhắc được cả người
   ngoài nhóm).
2. Ứng viên = thành viên nhóm; `@all` = cả nhóm; không nhắc chính mình; gõ tên không có thật thì chỉ
   là chữ thường. Không lưu bảng "bài ↔ người được nhắc".
3. Tạo thông báo `MENTIONED` cho từng người, khoá `MENTIONED:POST:<postId>:<userId>` hoặc
   `MENTIONED:COMMENT:<commentId>:<userId>`.
4. Lỗi ở bước này **chỉ ghi log** — bài đã lưu rồi, không được báo "đăng thất bại".

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `posts` | `author_id`, `group_id` (null = bài chung), `title`, `content` |
| `post_comments` | Bình luận |
| `post_likes` | Unique `(post_id, user_id)`; số tim = đếm dòng |
| `post_attachments` | Tệp blob, tên, kiểu, kích thước |
| `group_members`, `groups` | Đọc (qua `groups.isMember`) |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /community/posts?groupId=&...` | Danh sách bài (chung hoặc của một nhóm) |
| `GET /community/posts/:id` | Chi tiết + bình luận |
| `POST /community/posts` | Đăng bài (kèm `groupId` nếu là bài nhóm, tệp dạng data URL) |
| `DELETE /community/posts/:id` | Xoá bài |
| `POST /community/posts/:id/comments` | Bình luận |
| `DELETE /community/comments/:id` | Xoá bình luận |
| `POST /community/posts/:id/like` | Thả / bỏ tim |
| `GET /community/attachments/:id` | Tải tệp |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/community/community.routes.ts` | Endpoint `/community/*` (trần body 5 MB đặt ở `app.ts`), validate Zod. **Cố ý không có `requireRole`**: diễn đàn mở cho cả hai vai trò, quản trị viên vào để kiểm duyệt |
| `be/src/modules/community/community.controller.ts` | `list`, `detail`, `create`, `remove`, `comment`, `removeComment`, `like`, `attachment` |
| `be/src/modules/community/community.service.ts` | `listPosts`, `getPost`, `createPost`, `deletePost`, `createComment`, `deleteComment`, `toggleLike`, `getAttachmentContent` — mọi lối kiểm thành viên khi bài thuộc nhóm; ghi nhật ký khi quản trị viên xoá nội dung người khác |
| `be/src/modules/community/mention.service.ts` | `notifyMentions` — tách người được nhắc, tạo thông báo, tự nuốt lỗi |
| `be/src/modules/groups/group.service.ts` | `isMember` (nhóm bị chặn thì false với mọi người), `listMentionTargets` |
| `be/src/modules/statistics/statistics.service.ts`, `be/src/modules/shop/shop.frame.ts` | Cấp độ và khung viền tác giả |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/community/components/CommunityPage.tsx` | Trang Cộng đồng: bộ lọc, sắp xếp, tìm, danh sách `PostCard`, mở chi tiết, nút đăng bài |
| `fe/src/features/community/components/PostComposer.tsx` | Form đăng bài: tiêu đề, nội dung, đính kèm (kiểm loại/cỡ trước khi gửi), ô gợi ý `@` khi ở trong nhóm |
| `fe/src/features/community/components/PostDetailView.tsx` | Chi tiết bài: nội dung, tệp, thả tim, bình luận, xoá; `AuthorLine` (avatar + khung + cấp độ + thời gian) |
| `fe/src/features/community/components/MentionBox.tsx` | `MentionBox` (ô gõ có gợi ý thành viên khi gõ `@`) và `MentionText` (tô đậm đề cập khi hiển thị) |
| `fe/src/features/community/components/AttachmentView.tsx` | `AttachmentList` — xem ảnh, tải tệp (fetch kèm token); `formatFileSize` |
| `fe/src/features/community/community.api.ts` | Hàm gọi `/community/*`, `fetchAttachmentUrl` (Blob → object URL) |
| `fe/src/features/community/community.hooks.ts` | `communityKeys` — **khoá danh sách bắt buộc chứa `groupId`**, thiếu là bảng tin nhóm và diễn đàn dùng chung ô cache; `usePosts`, `usePost` (cả hai tự tải lại 30 giây; danh sách giữ trang cũ khi đổi bộ lọc để không nháy trắng), mutation đăng/xoá bài, bình luận, thả tim |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/community.schema.ts` | `createPostSchema`, `postAttachmentInputSchema`, `createCommentSchema`, `postQuerySchema`; kiểu `PostSummary`, `PostDetail`, `PostAuthor`, `PostAttachmentInfo`, `PostCommentRow`, `LikeResult` |
| `shared/src/attachment/attachment.ts` | `MAX_ATTACHMENTS_PER_POST` (3), `ATTACHMENT_MAX_BYTES` (900 KB), danh sách kiểu tệp, `parseAttachmentDataUrl`, `sanitizeFileName` |
| `shared/src/mention/mention.ts` | `MENTION_ALL`, `parseMentions`, `matchMentions` — FE và BE tách đề cập bằng cùng hàm |

## 8. Luồng lấy dữ liệu — đăng bài trong nhóm có `@`

1. `PostComposer` (trong `GroupDetailPage`) gợi ý `@` từ `useMentionTargets(groupId)` → `GET /groups/:id/mentions`.
2. Gửi → `useCreatePost` → `POST /community/posts {groupId, title, content, attachments}`.
3. `community.service.createPost`: `isMember` → kiểm tệp → transaction ghi `posts` rồi từng
   `post_attachments`.
4. Sau commit: `notifyMentions` tách đề cập bằng `matchMentions`, tạo `MENTIONED` cho từng người.
5. FE làm mới `communityKeys.list(groupId)`; người được nhắc thấy thông báo ở chuông.

## 9. Liên quan

[17](17-nhom-lop.md) (bảng tin và tài liệu nhóm), [18](18-thong-bao-nhac-nho.md) (`MENTIONED`),
[21](21-quan-tri-he-thong.md) (nhật ký khi quản trị viên xoá).
