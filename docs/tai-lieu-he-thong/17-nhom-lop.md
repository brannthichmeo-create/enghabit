# 17. Nhóm lớp

> **Màn hình:** `/groups` (tab `?tab=mine|pending|discover`), `/groups/:id` (Bảng tin, Tài liệu nhóm,
> Flashcard, Thành viên, Yêu cầu, Cài đặt) · **Module BE:** `groups` (+ `community` cho bài đăng) ·
> **Cờ tính năng:** `GROUPS` (phụ thuộc `COMMUNITY`) · **Ai dùng:** người học (trưởng nhóm / thành
> viên); quản trị viên dùng `/admin/groups` · **Đặc tả sâu:** `docs/logic-nghiep-vu/groups.md`

## 1. Mục đích

Không gian trao đổi nội bộ do người học tự lập (lớp học, nhóm ôn thi), tách khỏi diễn đàn chung. Nhóm
gom ba thứ của module khác về một chỗ: **bảng tin** (bài của `community` có `group_id`), **tài liệu**
(tệp đính kèm của các bài đó) và **bộ thẻ** trưởng nhóm chia sẻ (bộ của `library`).

## 2. Nghiệp vụ và logic

### 2.1 Tạo và vào nhóm

| Việc | Quy tắc |
| --- | --- |
| Tạo | Ai cũng tạo được; người tạo là **trưởng nhóm** đầu tiên. Mã nhóm **8 chữ số** sinh bằng `randomInt` của `node:crypto` (không dùng `Math.random` — mã là thứ duy nhất bảo vệ nhóm riêng tư) |
| Công khai / riêng tư | Nhóm công khai tìm được bằng tên; nhóm riêng tư chỉ vào được qua **mã** |
| Mã nhóm | Chỉ hiện **bên trong** trang nhóm, không hiện trên thẻ ở danh sách |
| Phê duyệt | Trưởng nhóm bật/tắt. Tắt → vào thẳng. Bật → yêu cầu chờ duyệt, mọi trưởng nhóm nhận thông báo |
| Từ chối | **Bắt buộc có lý do**. Người xin đọc lý do ở tab **Chờ duyệt** của `/groups` (có nút Xem lý do, Yêu cầu lại). Xin lại **xoá lý do cũ** và về `PENDING` |
| Huỷ yêu cầu | Người xin tự huỷ yêu cầu `PENDING` hoặc `REJECTED` (nút **Huỷ yêu cầu** ở tab Chờ duyệt, thẻ rời tab; thẻ nhóm đang chờ cũng có nút). Xoá dòng có điều kiện trạng thái — trưởng nhóm duyệt trước một nhịp thì người huỷ nhận 404 |
| Ảnh bìa | Trưởng nhóm đổi/gỡ ở đầu trang nhóm (cắt 3:1, JPEG/PNG/WebP, ≤ 500KB); cũng là ảnh trên thẻ ở danh sách. Nhóm bị chặn thì ẩn ảnh và không đổi được |
| Duyệt cùng lúc | `updateMany ... where status = PENDING`: hai trưởng nhóm bấm cùng lúc thì một người nhận 404 |
| Tab trên URL | `?tab=pending` nằm trên URL chứ không trong state, để nút Quay lại (`navigate(-1)`) trả về đúng tab |

### 2.2 Thành viên

- Một nhóm có thể có **nhiều trưởng nhóm**, phong/hạ quyền lẫn nhau được.
- Trưởng nhóm thêm thẳng thành viên bằng tên tài khoản hoặc email, xoá thành viên.
- **Nhóm luôn còn ít nhất một trưởng nhóm**: `assertNotLastLeader` chặn hạ quyền, rời nhóm, bị xoá
  khi đó là trưởng nhóm cuối. Mất hết trưởng nhóm thì không ai duyệt được yêu cầu.
- Bấm vào thành viên hoặc tác giả bài mở hộp thoại hồ sơ (`UserProfileDialog` của Bạn bè).

### 2.3 Bảng tin, đề cập, tài liệu

- **Bảng tin** chính là module Cộng đồng với `groupId` (xem [16](16-cong-dong.md)), có đề cập `@` —
  người được nhắc do **backend tự tách** từ nội dung.
- **Tài liệu nhóm KHÔNG có bảng riêng, không có đường tải lên riêng**: là `post_attachments` của các
  bài có `group_id`, xếp theo bài mới nhất; tải về qua `/community/attachments/:id` (đã kiểm thành
  viên). Dựng kho tệp thứ hai là hai chỗ kiểm định dạng, hai chỗ kiểm quyền và tệp mất ngữ cảnh "ai
  đăng, trong bài nào".

### 2.4 Bộ thẻ trong nhóm (tab Flashcard)

- **Chia sẻ KHÔNG nhân bản bộ thẻ**: `group_study_sets` chỉ là một dòng liên kết mở thêm quyền đọc;
  bộ vẫn là một dòng duy nhất trong `topics` do chủ sửa ở Thư viện.
- Chỉ trưởng nhóm chia sẻ và gỡ, và chỉ chia sẻ được bộ **của chính mình** (kể cả riêng tư). Trong
  nhóm mọi bộ mang nhãn "Nội bộ"; ở Thư viện chế độ của bộ giữ nguyên.
- Quyền đọc được mở ở **đúng một chỗ**: nhánh thứ ba của `readableSetWhere` (`library.access.ts`), có
  lọc cả nhóm bị chặn lẫn bộ bị chặn.
- Chia sẻ thì mọi thành viên nhận thông báo `GROUP_STUDY_SET_SHARED`.
- **Gỡ chia sẻ không xoá tiến độ** — chia sẻ lại là học tiếp.

### 2.5 Nhóm bị quản trị viên chặn

`isMember` trả **false với mọi người** → bài, bình luận, tim, tệp, tài liệu, bộ thẻ chia sẻ đều khoá.
Ngoài ra chặn riêng: sửa nhóm, xin vào, chia sẻ/gỡ bộ thẻ; nhóm biến khỏi tìm kiếm. Thành viên vẫn mở
được trang nhóm để **đọc nguyên văn lý do chặn**.

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `groups` | `name`, `description`, `code` (8 chữ số, unique), `visibility`, `require_approval`, `blocked_at`, `blocked_reason` |
| `group_members` | `role` LEADER/MEMBER; unique `(group_id, user_id)` |
| `group_join_requests` | Một dòng mỗi cặp (nhóm, người): `status`, `reject_reason` |
| `group_study_sets` | Liên kết bộ thẻ ↔ nhóm; unique `(group_id, topic_id)` |
| `posts`, `post_attachments` | Bảng tin và tài liệu (của module Cộng đồng) |
| `topics` | Bộ thẻ để chia sẻ |
| `activity_logs`, `user_streaks` | Đọc: số hoạt động và chuỗi ở danh sách thành viên |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /groups/mine` | Nhóm của tôi |
| `GET /groups/mine/requests` | Yêu cầu đang chờ và bị từ chối (tab Chờ duyệt) |
| `GET /groups/search?q=` | Tìm nhóm công khai, chưa bị chặn |
| `GET /groups/code/:code` | Tìm bằng mã |
| `POST /groups`, `GET` / `PATCH` / `DELETE /groups/:id` | Tạo / xem / sửa / xoá nhóm |
| `POST /groups/:id/join`, `POST /groups/:id/leave` | Xin vào (hoặc vào thẳng) / rời nhóm |
| `GET/PUT/DELETE /groups/:id/cover` | Xem (theo quyền thấy thẻ nhóm) / đổi / gỡ ảnh bìa (đổi, gỡ: trưởng nhóm) |
| `DELETE /groups/:id/join` | Huỷ yêu cầu vào nhóm (đang chờ hoặc bị từ chối) của chính mình |
| `POST /groups/:id/requests/:userId/approve`, `.../reject` | Duyệt / từ chối (kèm lý do) |
| `POST /groups/:id/members`, `PATCH .../members/:userId/role`, `DELETE .../members/:userId` | Thêm / đổi vai trò / xoá thành viên |
| `GET /groups/:id/mentions` | Ứng viên cho ô gợi ý `@` |
| `GET /groups/:id/documents` | Tài liệu nhóm |
| `GET` / `POST /groups/:id/study-sets`, `DELETE .../study-sets/:setId` | Bộ thẻ trong nhóm: xem / chia sẻ / gỡ |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/groups/group.routes.ts` | Endpoint `/groups/*`, validate Zod. Không có `requireRole` — quyền ở đây theo vai trò **trong nhóm** (trưởng nhóm / thành viên), kiểm trong service |
| `be/src/modules/groups/group.controller.ts` | Một hàm cho mỗi endpoint |
| `be/src/modules/groups/group.service.ts` | `isMember`, tạo nhóm (sinh mã), sửa, xoá, tìm, `requestJoin`, `decideRequest`, `listMyJoinRequests`, quản lý thành viên + `assertNotLastLeader`, `listMentionTargets`, `listDocuments`, `listStudySets`, `shareStudySet`, `unshareStudySet`, `toBlockInfo`; gửi thông báo cho từng việc |
| `be/src/modules/community/community.service.ts` | Bài đăng, bình luận, tệp của nhóm |
| `be/src/modules/library/library.access.ts` | Nhánh quyền "bộ được chia sẻ vào nhóm" |
| `be/src/modules/admin/admin-group.service.ts` | Quản trị viên xem, cảnh báo, chặn/mở chặn |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/groups/components/GroupsPage.tsx` | Trang Nhóm lớp, ba tab trên URL: **Nhóm của tôi**, **Chờ duyệt** (yêu cầu chờ/bị từ chối, xem lý do, yêu cầu lại), **Khám phá nhóm** (tìm theo tên, vào bằng mã); tạo nhóm |
| `fe/src/features/groups/components/GroupDetailPage.tsx` | Trang một nhóm: đầu trang (tên, mã, lý do chặn nếu có), các tab Bảng tin (dùng `PostComposer`, `PostDetailView` của Cộng đồng), Tài liệu nhóm, Flashcard, Thành viên, Yêu cầu và Cài đặt (chỉ trưởng nhóm) |
| `fe/src/features/groups/components/GroupDocumentsTab.tsx` | Tab Tài liệu nhóm: danh sách tệp, tìm theo tên, mở bài chứa tệp, tải về |
| `fe/src/features/groups/components/GroupStudySetsTab.tsx` | Tab Flashcard: bộ thẻ được chia sẻ, nút Học/Ôn; trưởng nhóm chọn bộ của mình để chia sẻ hoặc gỡ |
| `fe/src/features/groups/group.api.ts` | Hàm gọi `/groups/*` |
| `fe/src/features/groups/group.hooks.ts` | `groupKeys`; `useMyGroups`, `useGroupSearch`, `useGroupByCode`, `useGroup` (tự tải lại 30 giây), mutation tạo/sửa/xoá/vào/rời, `useDecideRequest`, `useMyJoinRequests`, quản lý thành viên, `useMentionTargets`, `useGroupDocuments`, `useGroupStudySets`, `useShareStudySet`, `useUnshareStudySet` |
| `fe/src/features/friends/components/UserProfileDialog.tsx` | Hồ sơ khi bấm vào thành viên/tác giả |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/group.schema.ts` | `GROUP_CODE_LENGTH`, `groupCodeSchema`, schema tạo/sửa/tìm/vào/thêm thành viên/từ chối/đổi vai trò/tài liệu/chia sẻ bộ thẻ, schema phía quản trị (`blockGroupSchema`, `warnGroupSchema`); kiểu `GroupSummary`, `GroupDetail`, `GroupMemberRow`, `GroupDocumentRow`, `GroupStudySetRow`, `MyJoinRequestRow` |
| `shared/src/mention/mention.ts` | `matchMentions` cho ô gợi ý và thông báo |

## 8. Luồng lấy dữ liệu

### 8.1 Xin vào nhóm có phê duyệt

1. Tab Khám phá → `useJoinGroup` → `POST /groups/:id/join`.
2. `group.service.requestJoin`: nhóm bị chặn → 403; bật phê duyệt → upsert `group_join_requests` về
   `PENDING` (xoá lý do cũ), báo mọi trưởng nhóm `GROUP_JOIN_REQUEST`.
3. Trưởng nhóm mở tab Yêu cầu → duyệt → `POST /groups/:id/requests/:userId/approve` → thêm
   `group_members`, báo người xin `GROUP_JOIN_APPROVED`.
4. Ở phía người xin, nhóm tự sang tab Nhóm của tôi ở lần tải kế tiếp.

### 8.2 Thành viên học một bộ được chia sẻ

1. Tab Flashcard → `useGroupStudySets(groupId)` → `GET /groups/:id/study-sets` (kiểm `isMember`).
2. Bấm Học → `/learn?set=<id>` → `study.service` kiểm `findReadableSet` → nhánh 3 của
   `readableSetWhere` thấy bộ được chia sẻ vào nhóm của người này → cho học.

## 9. Liên quan

[16](16-cong-dong.md) (bảng tin), [03](03-thu-vien-bo-the.md) (quyền đọc bộ thẻ),
[18](18-thong-bao-nhac-nho.md) (các thông báo `GROUP_*`), [21](21-quan-tri-he-thong.md) (chặn nhóm).
