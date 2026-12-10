# 3. Thư viện bộ thẻ

> **Màn hình:** `/library` (tab Khám phá, Của tôi), `/library/:id` (chi tiết bộ) ·
> **Module BE:** `library`, `topics` · **Cờ tính năng:** `VOCABULARY` (hiển thị "Thư viện"; tắt thì
> Học và Ôn tập tắt theo) · **Ai dùng:** người học; quản trị viên soạn bộ "Hệ thống" ở
> `/admin/content` · **Đặc tả sâu:** `docs/ke-hoach-hoc-on-flashcard.md`, `docs/logic-nghiep-vu/library.md`

## 1. Mục đích

Nơi chứa **nội dung học**: bộ thẻ từ vựng. Người học khám phá bộ công khai, tự soạn bộ riêng
(công khai hoặc riêng tư), nhập thẻ từ tệp Excel/CSV, đặt ảnh bìa và báo cáo bộ vi phạm. Module
này giữ **định nghĩa duy nhất về quyền đọc bộ thẻ** mà Học, Ôn tập, Nhóm lớp, cron nhắc nhở và
Trợ lý AI đều dùng lại.

## 2. Nghiệp vụ và logic

### 2.1 Khái niệm

- **Bộ thẻ = bảng `topics`, thẻ = bảng `vocabularies`** (từ, nghĩa, phiên âm, ví dụ). Không có bảng
  StudySet/Flashcard riêng.
- `topics.owner_id` null là bộ **"Hệ thống"** do quản trị viên soạn (luôn công khai); có giá trị là
  bộ người học tự tạo. Tác giả hiển thị lấy từ `owner_id`, không lấy `created_by_id`.
- Chế độ: `PUBLIC` (ai cũng thấy ở Khám phá) hoặc `PRIVATE` (chỉ chủ và nhóm được chia sẻ).

### 2.2 Quyền đọc — `library.access.ts`

Một người đọc được một bộ khi thoả **một trong ba**:

1. Bộ của chính mình (kể cả riêng tư hoặc đang bị chặn — chủ cần thấy lý do để sửa).
2. Bộ công khai hợp lệ: `PUBLIC`, chưa bị chặn, chủ còn `ACTIVE` (bộ Hệ thống luôn thoả).
3. Bộ được trưởng nhóm chia sẻ vào một nhóm mình là thành viên, nhóm và bộ đều chưa bị chặn.

Điều kiện `readableSetWhere(userId)` được gắn **ngay trong câu truy vấn** Prisma. Không có quyền →
**404**. Mọi truy vấn bộ thẻ, thẻ, tiến độ, lịch sử của người học đều phải đi qua đây.

### 2.3 Danh sách bộ thẻ

| Tab | Nguồn | Lọc |
| --- | --- | --- |
| Khám phá | `GET /library/sets` — chỉ bộ công khai hợp lệ, bỏ bộ chưa có thẻ, xếp theo số thẻ | Tìm theo tên/mô tả, cấp độ, tiến độ (`NEW` chưa học / `LEARNING` đang học / `DONE` đã học) **lọc ở BE**, phân trang |
| Của tôi | `GET /library/sets/mine` — mọi bộ của mình | Lọc tiến độ **tại chỗ ở FE** |

Mỗi bộ trả kèm `previewWords` (3 từ đầu, để vẽ ảnh xem trước) và `learnedCount` (số thẻ người xem
đã có lịch ôn). `learnedCount` đếm bằng **một** `groupBy` cho cả trang, không truy vấn theo từng
bộ. "Đã học" một thẻ = có dòng `user_vocab_progress`. Thẻ ở danh sách hiện nhãn Chưa học / Đang
học / Đã học.

### 2.4 Chi tiết bộ — `GET /library/sets/:id`

Trả thẻ, tiến độ của người xem (mới / tới hạn / quá hạn / yếu / đã thuộc — tính bằng
`study.summarizeProgress`), `canMultipleChoice` (≥ 4 thẻ mới làm trắc nghiệm được),
`hasPendingReport` (mình đã báo cáo và đang chờ xử lý). Từ đây người học bấm **Học**, **Ôn tập**,
**Nối từ**.

### 2.5 Soạn bộ thẻ — chỉ chủ bộ

- Tạo, sửa (tên, mô tả, cấp độ, đổi công khai ↔ riêng tư), xoá bộ; thêm, sửa, xoá thẻ.
- Chuyển sang riêng tư **không dọn dữ liệu gì**: truy vấn của người khác đã lọc bằng quyền; tiến
  độ của họ giữ nguyên, mở lại là học tiếp.
- Xoá bộ / xoá thẻ cascade tiến độ SRS và lịch sử ôn của **mọi** người học bộ đó; `activity_logs`
  giữ nguyên nên XP và chuỗi ngày không đổi.

### 2.6 Nhập thẻ từ tệp

- FE đọc tệp CSV/Excel (thư viện `read-excel-file`), tách thẻ, cho xem trước. Tối đa 500 dòng, tệp
  2 MB.
- `POST /library/sets/import` tạo bộ mới + thẻ trong **một transaction**; `POST
  /library/sets/:id/cards/import` thêm vào bộ có sẵn.
- BE chống trùng lại bằng `cardImportKey(word, meaning)` dùng chung với FE: bỏ thẻ trùng thẻ đã có
  và trùng nhau trong cùng lần nhập; trả `{created, skipped}`.

### 2.7 Ảnh bìa bộ thẻ

- Tác giả tải lên: chủ bộ qua `/library/sets/:id/cover`, quản trị viên với bộ Hệ thống qua
  `/admin/topics/:id/cover`. Logic chung ở `library.cover.ts`.
- Lưu **một ảnh gốc** (FE thu cạnh dài ≤ 1280 px, BE kiểm ≤ 500 KB, không SVG) cùng **hai vùng cắt
  độc lập** tính theo %: `detail_crop` (khung 3:1 ở trang chi tiết) và `card_crop` (khung 5:2 ở thẻ
  danh sách). Vẽ vùng cắt bằng CSS, không lưu ảnh đã cắt — để chỉnh lại vùng cắt được.
- Endpoint đọc ảnh **cần token** (bộ riêng tư cũng có ảnh), nên FE tải bằng `useAuthedImageSrc`.
- Bộ Hệ thống chưa có ảnh: vẽ **bìa mặc định** `SystemSetCoverArt` (logo mèo trên nền chuyển sắc
  theo token màu, tự đổi theo theme). Bộ người học chưa có ảnh: ảnh xem trước dựng từ 3 từ đầu.

### 2.8 Báo cáo vi phạm

1. Chỉ báo cáo bộ **công khai hợp lệ** của người khác; bộ Hệ thống không nhận báo cáo.
2. Ghi `study_set_reports` với `pending_key = "<setId>:<reporterId>"` unique → báo trùng trả 409.
3. Mọi quản trị viên nhận thông báo `STUDY_SET_REPORTED`; xử lý ở `/admin/study-sets` (tệp 21).

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `topics` | Bộ thẻ: `name`, `description`, `level`, `owner_id`, `visibility`, `blocked_at`, `blocked_reason` |
| `vocabularies` | Thẻ: `word`, `meaning`, `phonetic`, `example`, `topic_id` |
| `study_set_covers` | Ảnh bìa (blob) + `detail_crop`, `card_crop` |
| `study_set_reports` | Báo cáo vi phạm, `pending_key` unique |
| `user_vocab_progress` | Đọc để tính `learnedCount` và tiến độ (do tính năng Học ghi) |
| `group_study_sets`, `group_members`, `groups` | Đọc cho nhánh quyền "chia sẻ vào nhóm" |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /library/sets` | Tìm bộ công khai (tab Khám phá) |
| `GET /library/sets/mine` | Bộ của tôi |
| `GET /library/sets/:id` | Chi tiết bộ + thẻ + tiến độ |
| `POST /library/sets`, `PATCH /library/sets/:id`, `DELETE /library/sets/:id` | Tạo / sửa / xoá bộ |
| `POST /library/sets/import` | Tạo bộ mới từ tệp |
| `GET` / `PUT` / `DELETE /library/sets/:id/cover` | Ảnh bìa |
| `POST /library/sets/:id/cards`, `POST /library/sets/:id/cards/import` | Thêm thẻ / nhập thẻ vào bộ có sẵn |
| `PATCH /library/cards/:id`, `DELETE /library/cards/:id` | Sửa / xoá thẻ |
| `POST /library/sets/:id/reports` | Báo cáo vi phạm |
| `GET /topics`, `/topics/:id`, `/topics/:id/vocabulary`, `/topics/:id/cover` | **Chỉ quản trị viên**: đọc bộ Hệ thống để soạn |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/library/library.routes.ts` | Endpoint `/library/*`, `requireRole(USER)`, validate Zod |
| `be/src/modules/library/library.controller.ts` | Nhận request, gọi service, gửi blob ảnh bìa |
| `be/src/modules/library/library.service.ts` | Nghiệp vụ: tìm bộ công khai (lọc tiến độ ở BE), bộ của tôi, chi tiết, tạo/sửa/xoá bộ và thẻ, nhập thẻ (chống trùng, một transaction), báo cáo (báo admin), `learnedCountBySet` |
| `be/src/modules/library/library.access.ts` | **Chỗ duy nhất định nghĩa quyền đọc**: `publicSetWhere`, `readableSetWhere`, `startedSetWhere` (bộ đã bắt đầu học), `findReadableSet`, `findOwnedSet`, `pendingReportKey` |
| `be/src/modules/library/library.cover.ts` | Ảnh bìa dùng chung cho người học và quản trị viên: lưu, gỡ, đọc, `coverUrlFor`, `coverCropsFor` |
| `be/src/modules/topics/topic.routes.ts` | `/topics/*` chỉ cho `ADMIN` |
| `be/src/modules/topics/topic.service.ts` | Đọc bộ Hệ thống (`owner_id` null); tạo/sửa/xoá bộ Hệ thống (được `admin.routes` gọi), ghi nhật ký thao tác |
| `be/src/modules/study/study.service.ts` | `summarizeProgress` — tiến độ trên trang chi tiết |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/library/components/LibraryPage.tsx` | Trang Thư viện: hai tab Khám phá / Của tôi, ô tìm, bộ lọc cấp độ và tiến độ, nút tạo bộ, nhập từ tệp |
| `fe/src/features/library/components/StudySetCard.tsx` | Thẻ một bộ ở danh sách: ảnh bìa (vùng cắt 5:2), tên, tác giả (`authorLabel`), số thẻ, nhãn tiến độ (`setProgressState`) |
| `fe/src/features/library/components/StudySetDetailPage.tsx` | Trang chi tiết: ảnh bìa 3:1, tiến độ, danh sách thẻ, nút Học / Ôn tập / Nối từ, sửa bộ và thẻ (chủ bộ), báo cáo (người khác) |
| `fe/src/features/library/components/StudySetForms.tsx` | Biểu mẫu dùng chung với khu quản trị: `StudySetFormDialog`/`StudySetFormModal` (bộ thẻ; chế độ `publicOnly` cho admin), `CardFormView`/`CardForm` (thẻ), `ReportStudySetModal` |
| `fe/src/features/library/components/SetCover.tsx` | `CoverImage` (vẽ vùng cắt bằng CSS), `SystemSetCoverArt` (bìa mặc định bộ Hệ thống), `SetCover` (chọn ảnh bìa hoặc ảnh xem trước dựng từ chữ) |
| `fe/src/features/library/components/ImportCardsModal.tsx` | Đọc tệp Excel/CSV, tách và xem trước thẻ, báo dòng lỗi/trùng, gửi nhập |
| `fe/src/features/library/library.api.ts` | Hàm gọi `/library/*` |
| `fe/src/features/library/library.hooks.ts` | `libraryKeys`; `useStudySetSearch`, `useMyStudySets`, `useStudySet`; mutation tạo/sửa/xoá bộ, ảnh bìa, thẻ, nhập, báo cáo — ghi xong làm mới `libraryKeys` |
| `fe/src/shared/lib/authed-image.ts` | Tải ảnh bìa kèm token |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/study-set.schema.ts` | Schema tạo/sửa bộ, tìm kiếm (kể cả `progress`), báo cáo, ảnh bìa + vùng cắt (`STUDY_SET_COVER_ASPECT`); kiểu `StudySetSummary`, `StudySetDetail`, `StudySetCard` |
| `shared/src/schemas/vocabulary.schema.ts` | Schema thẻ (từ, nghĩa, phiên âm, ví dụ) |
| `shared/src/study/card-import.ts` | `parseCsv`, `detectColumns` (đoán cột từ/nghĩa từ tiêu đề), `buildCardImport` (tách thẻ, đánh trạng thái từng dòng), `cardImportKey` chống trùng — FE xem trước, BE kiểm lại bằng cùng hàm |
| `shared/src/study/study.ts` | Giới hạn nhập `CARD_IMPORT_MAX_ROWS` (500), `CARD_IMPORT_MAX_FILE_BYTES` (2 MB), độ dài ô tìm |

## 8. Luồng lấy dữ liệu

### 8.1 Mở tab Khám phá

1. `LibraryPage` gọi `useStudySetSearch({q, level, progress, page})`.
2. `library.api.searchSets` → `GET /library/sets?...`.
3. `library.service.searchPublicSets`: `topics.findMany({ where: publicSetWhere + có thẻ + lọc })`,
   rồi **một** `groupBy` trên `user_vocab_progress` để có `learnedCount` cho cả trang, cộng
   `previewWords` và URL ảnh bìa.
4. FE vẽ lưới `StudySetCard`; ảnh bìa từng thẻ tải riêng qua `useAuthedImageSrc`.

### 8.2 Mở một bộ

1. `StudySetDetailPage` gọi `useStudySet(id)` → `GET /library/sets/:id`.
2. Service gọi `findReadableSet(userId, id)` — không đọc được thì 404, trang hiện "không tìm thấy".
3. Đọc thẻ + tiến độ (`summarizeProgress`) rồi trả về.

## 9. Liên quan

- Học / Ôn tập / Nối từ đọc thẻ qua đúng quyền này → [04](04-hoc-on-tap-noi-tu.md).
- Trưởng nhóm chia sẻ bộ vào nhóm (nhánh quyền thứ 3) → [17](17-nhom-lop.md).
- Quản trị viên soạn bộ Hệ thống, chặn bộ vi phạm → [21](21-quan-tri-he-thong.md).
