# 20. Quản lý tính năng

> **Màn hình:** `/admin/features` · **Module BE:** `feature-flags` (đọc) + `admin` (ghi) ·
> **Cờ tính năng:** không áp dụng · **Ai dùng:** quản trị viên bật/tắt; mọi tài khoản đọc trạng thái ·
> **Đặc tả sâu:** `docs/ke-hoach-quan-ly-tinh-nang.md`
>
> **Đang tạm ẩn trên giao diện:** mục "Quản lý tính năng" trong sidebar quản trị bị comment `TẠM ẨN`.
> Route `/admin/features` và API vẫn chạy.

## 1. Mục đích

Cho quản trị viên bật/tắt từng tính năng của người học bằng công tắc, không cần sửa code hay deploy.
Tắt thì mục biến mất khỏi sidebar, gõ thẳng URL ra trang 404, và API của tính năng đó cũng trả 404.

## 2. Nghiệp vụ và logic

### 2.1. Danh mục và trạng thái

1. **Danh mục nằm trong mã nguồn** (`FEATURES` ở `shared/src/constants/features.ts`): khoá, nhãn, mô
   tả, các route bị khoá, và `dependsOn`. Thêm tính năng mới là thêm code, không phải thêm dòng DB —
   nếu danh mục nằm dưới DB thì máy nào quên chèn dòng là tính năng mới im lặng không chạy.
2. **Trạng thái nằm ở bảng `feature_flags`**. **Thiếu dòng nghĩa là BẬT.**
3. **Cố ý không có cờ** cho `auth`, `admin`, `profile`, `notifications` và trang Tổng quan: tắt được
   chúng là tự khoá cửa nhà mình.
4. Danh mục 16 tính năng và quan hệ phụ thuộc:

| Khoá | Nhãn | Route bị khoá | Phụ thuộc |
| --- | --- | --- | --- |
| `VOCABULARY` | Thư viện | `/library` | — |
| `LEARN` | Học | `/learn` | `VOCABULARY` |
| `FLASHCARDS` | Ôn tập | `/review` | `VOCABULARY` |
| `HABITS` | Thói quen | `/habits` | — |
| `GOALS` | Mục tiêu | `/goals` | — |
| `TODO` | Việc cần làm | `/todos` | — |
| `REPORT` | Báo cáo | `/report` | — |
| `LEADERBOARD` | Bảng xếp hạng | `/leaderboard` | — |
| `FRIENDS` | Bạn bè | `/friends` | — |
| `CHAT` | Trò chuyện | `/chat` | `FRIENDS` |
| `COMMUNITY` | Cộng đồng | `/community` | — |
| `GROUPS` | Nhóm lớp | `/groups` | `COMMUNITY` |
| `REWARDS` | Phần thưởng | (không có màn riêng) | — |
| `SHOP` | Cửa hàng | `/shop`, `/wallet`, `/inventory` | `REWARDS` |
| `CALENDAR` | Lịch | `/calendar` | — |
| `AI_ASSISTANT` | Trợ lý AI | `/assistant` | — |

Khoá `VOCABULARY` và `FLASHCARDS` giữ tên cũ để trạng thái đã lưu dưới DB vẫn còn hiệu lực.

### 2.2. Bật, tắt và phụ thuộc

1. **Tắt** một tính năng thì tắt luôn cả cây phụ thuộc (đệ quy): tắt Thư viện là Học và Ôn tập dừng
   theo. Kết quả trả về danh sách `alsoDisabled` để giao diện báo lại.
2. **Bật** một tính năng mà phụ thuộc còn tắt thì **400** "Phải bật … trước khi bật tính năng này".
3. Mỗi lần bật/tắt ghi một dòng nhật ký `FEATURE_ENABLED`/`FEATURE_DISABLED` (kèm các tính năng bị
   tắt theo), cùng transaction với lệnh ghi.
4. Hộp xác nhận khi tắt hiện **số người học đã dùng tính năng trong 7 ngày qua**, đếm từ
   `activity_logs` (`VOCAB_LEARNED` cho Thư viện, `QUIZ_COMPLETED` cho Học, `FLASHCARD_REVIEWED` cho
   Ôn tập, `HABIT_CHECKIN` cho Thói quen). Tính năng không sinh `activity_logs` hiện 0.
5. **Tắt là đảo ngược được.** Không dọn `activity_logs`, không xoá mục tiêu, thói quen, không tính lại
   chuỗi — bật lại là người học thấy lại đúng chỗ đang dở.

### 2.3. Chặn ở backend

1. `requireFeature(key)` gắn ở chỗ mount router trong `app.ts`; tính năng tắt thì trả **404**, không
   403 — với người học, tính năng đã tắt là không tồn tại.
2. `adminBypass`: nhánh `/community` cho quản trị viên đi qua, để tắt Cộng đồng không khoá luôn người
   kiểm duyệt. `/topics` không gắn cờ nào, để tắt Thư viện không làm quản trị viên mất khả năng soạn bộ
   "Hệ thống".
3. Vài chỗ kiểm cờ ở mức route hoặc service thay vì ở mount:
   - `REPORT` gắn trên đúng route `/statistics/report` — trang Tổng quan luôn phải chạy;
   - `/study` kiểm `LEARN` hoặc `FLASHCARDS` theo `source` trong service;
   - `scope=friends` của bảng xếp hạng kiểm `FRIENDS`;
   - job nhắc nhở và công cụ Trợ lý AI tự hỏi `featureService.isEnabled`.
4. Trạng thái cờ được cache trong tiến trình **30 giây**; lệnh bật/tắt xoá cache ngay
   (`invalidateCache`), nên độ trễ chỉ áp cho tiến trình khác.

### 2.4. Ba mức dùng cờ ở frontend

| Mức | Hàm | Khi chưa tải xong cờ | Dùng cho |
| --- | --- | --- | --- |
| Hiển thị | `useFeature(key)` | Coi là **BẬT** để giao diện không nháy | Mục sidebar, nút, khối trên trang |
| Gọi API | `useFeatureQueryEnabled(key)` | **CHỜ** biết chắc mới gọi | `enabled` của TanStack Query |
| Chặn route | `Gated` (`AppRoutes.tsx`) | Chưa biết thì **chưa vẽ gì**; tắt thì trang 404 | Route của tính năng |

Cờ được tải lại khi người dùng quay lại tab (`refetchOnWindowFocus`) — người đang mở app lúc quản trị
viên tắt tính năng sẽ thấy mục biến mất.

## 3. Dữ liệu

| Bảng | Vai trò |
| --- | --- |
| `feature_flags` | `key`, `is_enabled`, `updated_by_id`, `updated_at` — chỉ có dòng cho tính năng từng được bật/tắt |
| `admin_audit_logs` | Nhật ký bật/tắt (đối tượng `FEATURE`) |
| `activity_logs` (đọc) | Đếm người dùng gần đây cho hộp xác nhận |

## 4. API

| Method + đường dẫn | Ai | Việc |
| --- | --- | --- |
| `GET /features` | Mọi tài khoản đã đăng nhập | Bản đồ `{ khoá: bật/tắt }` — chỉ khoá và trạng thái, không nhãn |
| `GET /admin/features` | `ADMIN` | Danh sách đầy đủ: trạng thái, ai đổi lần cuối, lúc nào, `blockedBy`, `recentUsers` |
| `PATCH /admin/features/:key` | `ADMIN` | Bật/tắt, trả bản đồ cờ mới và `alsoDisabled` |

Phần ghi đặt ở `admin.routes.ts` vì mọi route `/admin/*` đã qua role-guard sẵn.

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/feature-flags/feature.guard.ts` | `requireFeature(key, { adminBypass })` — middleware trả 404 khi tắt |
| `be/src/modules/feature-flags/feature.service.ts` | `getFlags` (cache 30 giây, thiếu dòng là bật), `isEnabled`, `invalidateCache`, `listForAdmin` (kèm `blockedBy`, `recentUsers`), `setEnabled` (kiểm phụ thuộc, tắt cả cây, ghi nhật ký) |
| `be/src/modules/feature-flags/feature.routes.ts` | `GET /features` |
| `be/src/modules/admin/admin.routes.ts` | `GET /admin/features`, `PATCH /admin/features/:key` |
| `be/src/app.ts` | Gắn `requireFeature` vào từng nhánh router |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/feature-flags/components/AdminFeaturesPage.tsx` | Màn `/admin/features`: danh sách công tắc, mô tả, "Phải bật … trước", hộp xác nhận kèm số người dùng 7 ngày; tab Nhật ký (`FEATURE`) qua `AdminLogTabs` |
| `fe/src/features/feature-flags/feature-flag.api.ts` | `getFlags`, `listForAdmin`, `setEnabled` |
| `fe/src/features/feature-flags/feature-flag.hooks.ts` | `featureFlagKeys`; `useFeatureFlagsQuery` (staleTime 60 giây, tải lại khi quay lại tab), `useFeatureFlags`, `useFeature`, `useFeatureQueryEnabled`, `useAdminFeatures`, `useSetFeatureEnabled` |
| `fe/src/routes/AppRoutes.tsx` | Guard `Gated` cho từng route có cờ |
| `fe/src/shared/components/Sidebar.tsx` | Mỗi mục khai `flag`, ẩn khi `useFeature` trả false |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/constants/features.ts` | `FeatureKey`, `FEATURES` (danh mục), `findFeature`, `dependentsOf`, `allFeaturesEnabled`, kiểu `FeatureFlagMap` |
| `shared/src/schemas/feature.schema.ts` | `updateFeatureFlagSchema`, `featureKeyParamSchema`; kiểu `AdminFeatureRow`, `UpdateFeatureFlagResult` |
| `shared/src/constants/admin-audit.ts` | `FEATURE_ENABLED`, `FEATURE_DISABLED` |

## 8. Luồng lấy dữ liệu

### 8.1. Quản trị viên tắt Thư viện

1. `AdminFeaturesPage` → `useAdminFeatures` → `GET /admin/features` (đọc `feature_flags`, đếm
   `activity_logs` 7 ngày).
2. Bấm công tắc → `useConfirm` hiện "N người học đã dùng…" → `useSetFeatureEnabled` →
   `PATCH /admin/features/VOCABULARY { isEnabled: false }`.
3. `setEnabled` gom cây phụ thuộc (`LEARN`, `FLASHCARDS`), ghi `feature_flags` và nhật ký trong một
   transaction, xoá cache → trả `alsoDisabled` → toast báo cả ba đã tắt.

### 8.2. Người học sau khi tính năng bị tắt

1. Quay lại tab → `useFeatureFlagsQuery` gọi lại `GET /features` → mục Thư viện, Học, Ôn tập biến
   mất khỏi sidebar.
2. Gõ `/library` → `Gated` thấy cờ tắt → trang 404.
3. Gọi thẳng `GET /api/library/...` → `requireFeature(VOCABULARY)` → 404.

## 9. Liên quan

Mọi tính năng ở [03](03-thu-vien-bo-the.md)–[19](19-tro-ly-ai.md) có cờ đều chịu sự điều khiển này.
Nhật ký thao tác ở [21](21-quan-tri-he-thong.md).
