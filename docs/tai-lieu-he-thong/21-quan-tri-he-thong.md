# 21. Quản trị hệ thống

> **Màn hình:** `/admin` và mọi `/admin/*` · **Module BE:** `admin` (+ `topics`, `feature-flags`,
> `notifications`, `auth/password-reset`) · **Cờ tính năng:** không có · **Ai dùng:** chỉ quản trị viên ·
> **Đặc tả sâu:** `docs/luong-quen-mat-khau.md` (cấp lại mật khẩu)

## 1. Mục đích

Quản trị viên **vận hành hệ thống, không phải người học**. Đăng nhập bằng tài khoản `ADMIN` là vào
thẳng `/admin`: không có màn học, chuỗi ngày, XP, phần thưởng hay nhắc nhở học. Khu quản trị cho họ
theo dõi quy mô và sức khoẻ hệ thống, quản lý tài khoản, soạn nội dung học "Hệ thống", kiểm duyệt nội
dung người học đăng, và bật/tắt tính năng.

## 2. Nghiệp vụ và logic

### 2.1. Hai lớp chặn vai trò

- Frontend: route `/admin/*` bọc guard `Admin`; guard `Learner` đẩy quản trị viên khỏi màn học về
  `/admin`. Sidebar quản trị chỉ có mục của quản trị viên.
- Backend: `adminRoutes.use(requireAuth, requireRole(ADMIN))` cho toàn bộ `/admin/*`; ngược lại các
  module học tập chặn `requireRole(USER)`. Ẩn trên giao diện là chưa đủ — token gọi thẳng API vẫn phải
  bị chặn.
- Những chỗ dùng chung hai vai trò (sidebar, thanh trên cùng, trang cá nhân) tự ẩn khối học tập và
  không gọi API của người học khi người xem là quản trị viên.

### 2.2. Các màn hình

| Màn hình (nhãn sidebar) | Đường dẫn | Việc chính |
| --- | --- | --- |
| Tổng quan hệ thống | `/admin` | Số người dùng (tổng, quản trị, bị khoá, mới 7/30 ngày), người hoạt động 1/7/30 ngày, tỉ lệ quay lại 7 ngày, cơ cấu hoạt động theo loại, biểu đồ 30 ngày, kho nội dung, lượt đăng nhập 7 ngày, phiên đang mở, tình trạng DB, uptime, top người học. Tự làm mới 60 giây |
| Tài khoản | `/admin/users` | Tìm theo tên, tên tài khoản hoặc email; lọc vai trò/trạng thái; sắp xếp; xem hồ sơ chi tiết; đổi vai trò; khoá/mở khoá; xoá |
| Lượt truy cập | `/admin/access` | Nhật ký đăng nhập (cả lần thất bại, lý do, IP, user-agent), biểu đồ theo ngày, số người khác nhau, phiên đang mở |
| Nội dung học tập | `/admin/content`, `/admin/content/:id` | Bộ thẻ "Hệ thống" — xem như Thư viện của người học, tạo/sửa/xoá bộ, ảnh bìa, thẻ |
| Gửi thông báo | `/admin/announcements` | Gửi thông báo tới mọi người hoặc một vai trò — xem [18](18-thong-bao-nhac-nho.md) |
| Quản lý yêu cầu | `/admin/requests` | Duyệt / từ chối (kèm lý do) yêu cầu cấp lại mật khẩu; tab Nhật ký riêng |
| Quản lý tính năng | `/admin/features` | Bật/tắt tính năng (mục sidebar đang tạm ẩn) — xem [20](20-quan-ly-tinh-nang.md) |
| Quản lý nhóm | `/admin/groups` | Xem nhóm, gửi cảnh báo tới mọi thành viên, chặn/mở chặn — xem [17](17-nhom-lop.md) |
| Kiểm duyệt bộ thẻ | `/admin/study-sets` | Xem báo cáo vi phạm, chặn (bắt buộc lý do) / mở chặn bộ công khai, bỏ qua báo cáo — xem [03](03-thu-vien-bo-the.md) |
| Quản lý cửa hàng | `/admin/shop` | CRUD loại vật phẩm và vật phẩm, ảnh vật phẩm — xem [12](12-cua-hang-vi-kho.md) |
| Cộng đồng | `/community` | Dùng chung với người học; quản trị viên xoá được bài/bình luận của người khác — xem [16](16-cong-dong.md) |

### 2.3. Tài khoản: ba quy tắc an toàn

1. **Không tự hạ quyền, tự khoá, tự xoá chính mình** (400).
2. **Không hạ quyền, khoá hay xoá quản trị viên hoạt động cuối cùng** (`assertNotLastAdmin`). Mất hết
   quản trị viên thì phải sửa tay trong DB mới vào lại được.
3. **Khoá tài khoản thu hồi luôn mọi refresh token** (cùng transaction) và gọi `disconnectUser` để
   ngắt socket. Không thu hồi thì người bị khoá dùng tiếp tới khi token hết hạn 30 ngày. Xoá tài khoản
   cũng ngắt socket; nhật ký ghi **trước** lệnh xoá để còn chụp được tên.

**Quản trị viên không đặt mật khẩu hộ người dùng.** Việc cấp lại mật khẩu chỉ đi qua "Quản lý yêu cầu":
quản trị viên **duyệt**, mật khẩu mới do chính người dùng đặt (xem [01](01-tai-khoan-xac-thuc.md)).
Nhờ vậy quản trị viên không bao giờ biết mật khẩu của ai.

### 2.4. Lượt truy cập

Số liệu lượt truy cập lấy từ bảng `login_events` — mỗi lần đăng nhập, kể cả thất bại, một dòng.
`users.last_login_at` chỉ là bản sao cho nhanh. Khác `activity_logs`, bảng này gom theo **ngày giờ
máy chủ**: đăng nhập là sự kiện kỹ thuật, không gắn với "một ngày học" của riêng ai.

### 2.5. Nội dung học tập "Hệ thống"

- Bộ "Hệ thống" là dòng `topics` có `owner_id = null`, **luôn công khai** (backend ghi `PUBLIC` lúc
  tạo, biểu mẫu không có lựa chọn chế độ). Đây là **cùng dòng** người học đọc ở tab Khám phá — sửa ở
  đây là bên đó đổi ngay.
- Giao diện dùng lại thành phần của Thư viện: `StudySetCard`, `StudySetFormDialog` (bản `publicOnly`),
  `CardFormView`; mỗi phía tự nối API của mình.
- Đọc qua `/topics` (router chỉ cho `ADMIN`, không gắn cờ — tắt Thư viện không làm quản trị viên mất
  khả năng soạn). Ghi qua `/admin/topics*` và `/admin/vocabulary*`.
- Không sửa được bộ người học tự tạo; bộ người học chỉ bị **chặn** ở màn Kiểm duyệt, không bị xoá.

### 2.6. Nhật ký thao tác (`admin_audit_logs`)

Không có màn riêng. Mỗi màn quản lý có tab **Nhật ký** (`?tab=log`, `AdminLogTabs`) chỉ hiện thao tác
trên đúng loại đối tượng của màn đó:

| Màn | `targetTypes` |
| --- | --- |
| Tài khoản | `USER` |
| Nội dung học tập | `TOPIC`, `VOCABULARY` |
| Gửi thông báo | `ANNOUNCEMENT` |
| Quản lý tính năng | `FEATURE` |
| Quản lý nhóm | `GROUP` |
| Kiểm duyệt bộ thẻ | `STUDY_SET`, `STUDY_SET_REPORT` |
| Quản lý cửa hàng | `SHOP_TYPE`, `SHOP_ITEM` |
| Cộng đồng (chỉ quản trị viên thấy tab) | `POST`, `COMMENT` |

"Quản lý yêu cầu" giữ tab Nhật ký riêng, đọc thẳng bảng yêu cầu. Ở tab Nhật ký thì ẩn nút trên tiêu
đề (`useAdminLogTab`), vì hộp thoại nút đó mở nằm trong tab Quản lý.

Bốn quy tắc ghi nhật ký:

1. **Mọi thao tác ghi của quản trị viên đều ghi nhật ký**, bằng `recordAdminAction` ngay trong
   service, **cùng transaction** với lệnh ghi chính (truyền `tx`). Thao tác xoá ghi **trước** lệnh xoá.
2. **Chỉ thêm, không sửa, không xoá** — kể cả quản trị viên. API chỉ có hai route đọc.
3. **Chụp tên, không chỉ id** (`actor_name`, `target_label`), vì người thực hiện và đối tượng có thể bị
   xoá sau đó. `action`/`target_type` là chuỗi; danh mục nằm trong mã nguồn nên thêm thao tác mới không
   phải migrate.
4. **Chỉ ghi khi có gì đổi** (`diffFields` trả null thì bỏ qua) và **không bao giờ ghi blob** (ảnh chỉ
   ghi "đã thay ảnh" / "có ảnh, không có ảnh").

## 3. Dữ liệu

| Bảng | Vai trò ở khu quản trị |
| --- | --- |
| `users`, `refresh_tokens` | Danh sách tài khoản, phiên đang mở; khoá thì thu hồi token |
| `login_events` | Nguồn của màn Lượt truy cập và số đăng nhập ở Tổng quan |
| `activity_logs`, `user_streaks` | Người hoạt động, cơ cấu hoạt động, biểu đồ 30 ngày, top người học |
| `topics`, `vocabularies`, `study_set_covers` | Bộ thẻ "Hệ thống" và thẻ |
| `password_reset_requests` | Màn Quản lý yêu cầu |
| `study_set_reports`, `groups`, `shop_item_types`, `shop_items`, `shop_item_images`, `feature_flags`, `notifications` | Các màn còn lại (chi tiết ở file của từng tính năng) |
| `admin_audit_logs` | `actor_id`, `actor_name`, `action`, `target_type`, `target_id`, `target_label`, `changes` (JSON `{ trường: { from, to } }`), `note` (lý do, nội dung cảnh báo…), `created_at` |

## 4. API

Mọi route dưới đây có tiền tố `/admin`, qua `requireAuth` + `requireRole(ADMIN)`.

| Nhóm | Endpoint |
| --- | --- |
| Tổng quan | `GET /overview` |
| Tài khoản | `GET /users`, `GET /users/:id`, `PATCH /users/:id/role`, `PATCH /users/:id/status`, `DELETE /users/:id` |
| Lượt truy cập | `GET /access/overview`, `GET /access/logs` |
| Nhật ký | `GET /audit-logs`, `GET /audit-logs/actors` |
| Yêu cầu mật khẩu | `GET /password-reset-requests`, `POST /password-reset-requests/:id/approve`, `POST /password-reset-requests/:id/reject` |
| Thông báo | `GET /announcements/audience`, `POST /announcements` |
| Nhóm | `GET /groups`, `GET /groups/:id`, `POST /groups/:id/warn`, `POST /groups/:id/block`, `POST /groups/:id/unblock` |
| Bộ thẻ "Hệ thống" | `POST /topics`, `PATCH /topics/:id`, `DELETE /topics/:id`, `PUT`/`DELETE /topics/:id/cover`, `POST /vocabulary`, `PATCH`/`DELETE /vocabulary/:id` |
| Kiểm duyệt bộ thẻ | `GET /study-set-reports`, `POST /study-set-reports/:id/dismiss`, `GET /study-sets/:id`, `POST /study-sets/:id/block`, `POST /study-sets/:id/unblock` |
| Tính năng | `GET /features`, `PATCH /features/:key` |
| Cửa hàng | `GET`/`POST /shop/types`, `PATCH`/`DELETE /shop/types/:id`, `GET`/`POST /shop/items`, `PATCH`/`DELETE /shop/items/:id`, `DELETE /shop/items/:id/image` |

Đọc bộ "Hệ thống": `GET /topics`, `GET /topics/:id`, `GET /topics/:id/vocabulary`, `GET /topics/:id/cover`
(router `topics`, chỉ `ADMIN`).

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/admin/admin.routes.ts` | Toàn bộ `/admin/*`, role-guard một lần ở đầu; validate Zod rồi gọi service của `admin` hoặc của module sở hữu (`featureService`, `notificationService`, `passwordResetService`, `topicService`) |
| `be/src/modules/admin/admin.service.ts` | `listUsers`, `getUserDetail`, `updateUserRole`, `updateUserStatus` (thu hồi token, ngắt socket), `deleteUser`, `assertNotLastAdmin`; `listLoginEvents`, `getAccessOverview`; `getSystemOverview`; `createVocabulary`, `updateVocabulary`, `deleteVocabulary` |
| `be/src/modules/admin/admin-audit.service.ts` | `recordAdminAction` (nhận `tx`), `diffFields`, `createdFields`, `toAuditValue`, `listAuditLogs`, `listAuditActors` |
| `be/src/modules/admin/admin-group.service.ts` | `listGroups`, `getGroupDetail`, `warnGroup`, `blockGroup`, `unblockGroup` |
| `be/src/modules/admin/admin-study-set.service.ts` | `listReports`, `getStudySet`, `dismissReport`, `blockSet`, `unblockSet` |
| `be/src/modules/admin/admin-shop.service.ts` | `listTypes`, `createType`, `updateType`, `deleteType`, `listItems`, `createItem`, `updateItem`, `deleteItem`, `deleteItemImage` |
| `be/src/modules/topics/topic.routes.ts`, `topic.service.ts` | Đọc bộ "Hệ thống" (`listTopics`, `getTopic`, `listVocabularyByTopic`, `getTopicCover`); ghi `createTopic`, `updateTopic`, `deleteTopic`, `updateTopicCover`, `removeTopicCover` |
| `be/src/modules/auth/password-reset.service.ts` | Duyệt / từ chối yêu cầu cấp lại mật khẩu |
| `be/src/lib/realtime.ts` | `disconnectUser` — ngắt socket của tài khoản bị khoá/xoá |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/admin/components/AdminOverviewPage.tsx` | Trang Tổng quan hệ thống |
| `fe/src/features/admin/components/TrendChart.tsx` | Biểu đồ xu hướng 30 ngày của Tổng quan |
| `fe/src/features/admin/components/AdminUsersPage.tsx` | Bảng tài khoản, bộ lọc, hồ sơ chi tiết, đổi vai trò, khoá, xoá (hỏi xác nhận bằng `useConfirm`) |
| `fe/src/features/admin/components/AdminAccessPage.tsx` | Biểu đồ và nhật ký đăng nhập |
| `fe/src/features/admin/components/AdminContentPage.tsx` | Danh sách bộ "Hệ thống" (dùng `StudySetCard`), tạo bộ |
| `fe/src/features/admin/components/AdminContentSetPage.tsx` | Chi tiết một bộ: sửa, ảnh bìa, thêm/sửa/xoá thẻ (`CardFormView`) |
| `fe/src/features/admin/components/AdminRequestsPage.tsx` | Yêu cầu cấp lại mật khẩu: duyệt, từ chối kèm lý do, tab Nhật ký |
| `fe/src/features/admin/components/AdminGroupsPage.tsx` | Nhóm: xem, cảnh báo, chặn/mở chặn |
| `fe/src/features/admin/components/AdminStudySetsPage.tsx` | Báo cáo vi phạm bộ thẻ: chặn, mở chặn, bỏ qua |
| `fe/src/features/admin/components/AdminShopPage.tsx` | Loại vật phẩm và vật phẩm, tải ảnh |
| `fe/src/features/admin/components/AdminLogTabs.tsx` | Khung hai tab Quản lý / Nhật ký trên URL `?tab=log`; `useAdminLogTab` |
| `fe/src/features/admin/components/AuditLogPanel.tsx` | Bảng nhật ký, phân trang: lọc theo người thực hiện và (với màn nhiều loại) loại đối tượng; hiện thay đổi trước/sau |
| `fe/src/features/admin/audit-labels.ts` | Nhãn tiếng Việt cho từng `AdminAction` và tên trường |
| `fe/src/features/admin/admin.api.ts` | Hàm gọi mọi endpoint ở mục 4 |
| `fe/src/features/admin/admin.hooks.ts` | `adminKeys` và các hook: `useSystemOverview` (làm mới 60 giây), `useAdminUsers`, `useAdminUser`, `useUpdateUserRole`, `useUpdateUserStatus`, `useDeleteUser`, `useAccessOverview`, `useLoginEvents`, `useAuditLogs`, `useAuditActors`, `useResetRequests`, `useApproveResetRequest`, `useRejectResetRequest`, `useTopics`, `useTopic`, `useTopicVocabulary`, các hook ghi bộ thẻ/thẻ/ảnh bìa, các hook nhóm, kiểm duyệt bộ thẻ và cửa hàng |
| `fe/src/features/notifications/components/AnnouncementPage.tsx` | Màn Gửi thông báo |
| `fe/src/features/feature-flags/components/AdminFeaturesPage.tsx` | Màn Quản lý tính năng |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/admin.schema.ts` | Schema truy vấn/ghi của khu quản trị (lọc tài khoản, đổi vai trò/trạng thái, nhật ký, đăng nhập, nhóm, kiểm duyệt, cửa hàng); kiểu `SystemOverview`, `AccessOverview`… |
| `shared/src/constants/admin-audit.ts` | `AdminAction`, `AuditTargetType`, bảng thao tác → loại đối tượng |
| `shared/src/schemas/password-reset.schema.ts` | `rejectResetRequestSchema`, `resetRequestQuerySchema` |

## 8. Luồng lấy dữ liệu

### 8.1. Trang Tổng quan hệ thống

1. `AdminOverviewPage` → `useSystemOverview()` → `GET /admin/overview`, tự gọi lại mỗi 60 giây.
2. `getSystemOverview` chạy song song các truy vấn đếm trên `users`, `activity_logs` (người hoạt động
   theo `local_date`, cơ cấu theo loại, chuỗi 30 ngày), `login_events`, `refresh_tokens`, `topics`,
   `vocabularies`, kèm một lệnh thử kết nối DB và `process.uptime()`.
3. FE vẽ các ô số, `TrendChart` và bảng top người học.

### 8.2. Khoá một tài khoản

1. `AdminUsersPage` → `useConfirm` → `useUpdateUserStatus` → `PATCH /admin/users/:id/status { status: LOCKED }`.
2. `updateUserStatus`: chặn tự khoá mình, chặn khoá quản trị viên cuối; trong một transaction đổi
   `users.status`, thu hồi mọi `refresh_tokens` còn hạn, ghi `recordAdminAction(..., tx)`.
3. Sau transaction gọi `disconnectUser` để ngắt socket trò chuyện.
4. FE làm mới `adminKeys`; tab Nhật ký của màn Tài khoản hiện dòng mới.

### 8.3. Đọc tab Nhật ký

1. `AdminLogTabs` đọc `?tab=log` → `AuditLogPanel` → `useAuditLogs({ targetTypes, ... })` →
   `GET /admin/audit-logs`.
2. `listAuditLogs` lọc `admin_audit_logs` theo loại đối tượng và người thực hiện, mới nhất trước; trả tên đã
   chụp lúc ghi, không join sang `users`.

## 9. Liên quan

Đăng nhập và cấp lại mật khẩu ở [01](01-tai-khoan-xac-thuc.md); nội dung và kiểm duyệt bộ thẻ ở
[03](03-thu-vien-bo-the.md); cửa hàng ở [12](12-cua-hang-vi-kho.md); cộng đồng và nhóm ở
[16](16-cong-dong.md), [17](17-nhom-lop.md); thông báo ở [18](18-thong-bao-nhac-nho.md); tính năng ở
[20](20-quan-ly-tinh-nang.md).
