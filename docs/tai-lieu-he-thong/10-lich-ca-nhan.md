# 10. Lịch cá nhân

> **Màn hình:** `/calendar` (xem Tháng hoặc Tuần) · **Module BE:** `calendar` ·
> **Cờ tính năng:** `CALENDAR` · **Ai dùng:** người học ·
> **Đặc tả sâu:** `docs/superpowers/specs/2026-10-31-calendar-personal-design.md`
>
> **Đang tạm ẩn:** mục Lịch trên sidebar bị ẩn (`TẠM ẨN` trong `Sidebar.tsx`); route và API vẫn chạy.

## 1. Mục đích

Cho người học tự ghi lịch cá nhân (buổi học nhóm, lịch thi, giờ luyện nói…) theo kiểu Google
Calendar. Chỉ chủ lịch xem và sửa được. Lịch **không ghi `activity_logs`**, không ảnh hưởng XP,
chuỗi ngày hay thống kê.

## 2. Nghiệp vụ và logic

### 2.1 Lịch đơn và lịch lặp

| Trường | Quy tắc |
| --- | --- |
| `title` | Bắt buộc, ≤ 100 ký tự |
| `notes` | ≤ 200 ký tự |
| `startsAt`, `endsAt` | Ngày giờ có múi giờ (ISO); kết thúc không trước bắt đầu |
| `recurrence` | `NONE`, `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY` |
| `recurrenceEndsAt` | **Bắt buộc** với lịch lặp; không trước ngày bắt đầu; hiểu theo ngày của người dùng |

Lịch lặp hằng tháng/năm gặp ngày không tồn tại (31/2) thì tháng đó không sinh lần nào.

### 2.2 Lưu một chuỗi, sinh lần xuất hiện khi đọc

Không lưu từng lần lặp thành một dòng. Backend lưu **một dòng cho cả chuỗi** và **sinh các lần
xuất hiện** trong khoảng đang xem (`generateCalendarOccurrences`). Mỗi lần xuất hiện được nhận diện
bằng `calendarId + occurrenceKey` (ngày giờ UTC gốc của lần đó).

### 2.3 Sửa và xoá một lịch lặp — hai phạm vi (`CalendarScope`)

| Phạm vi | Sửa | Xoá |
| --- | --- | --- |
| `THIS` — "Chỉ lịch này" | Tạo/cập nhật **ngoại lệ** cho đúng `occurrenceKey` (ghi đè tiêu đề, ghi chú, giờ) | Ngoại lệ đánh dấu `is_deleted` |
| `FUTURE` — "Tất cả lịch còn lại" (lần này và các lần sau) | Cắt chuỗi cũ tới lần **trước** lần được chọn, tạo chuỗi mới từ lần được chọn với nội dung mới. Ngoại lệ của chuỗi cũ không mang sang | Cắt chuỗi tại lần trước đó, xoá ngoại lệ phía sau; nếu chọn lần đầu tiên thì xoá cả chuỗi |

Lịch đã qua **không bao giờ bị dời hay ghi đè** khi sửa "các lần sau".

### 2.4 Đọc

`GET /calendar?from=&to=` (tối đa 366 ngày): lấy mọi chuỗi của người dùng, sinh lần xuất hiện trong
khoảng theo múi giờ người dùng, áp ngoại lệ (bỏ lần đã xoá, thay giá trị ghi đè), chỉ giữ lần giao
với khoảng.

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `personal_calendars` | Một chuỗi lịch: `user_id`, `title`, `notes`, `starts_at`, `ends_at` (UTC), `recurrence`, `recurrence_ends_at` (DATE) |
| `personal_calendar_exceptions` | Ngoại lệ của một lần: `calendar_id`, `occurrence_key`, `is_deleted`, `title`, `notes`, `overridden_start`, `overridden_end`; unique `(calendar_id, occurrence_key)` |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /calendar?from=&to=` | Các lần xuất hiện trong khoảng |
| `POST /calendar` | Tạo lịch đơn hoặc chuỗi |
| `GET /calendar/:id` | Chi tiết (một lần cụ thể nếu kèm `occurrenceKey`) |
| `PATCH /calendar/:id` | Sửa, kèm `scope` và `occurrenceKey` |
| `DELETE /calendar/:id` | Xoá, kèm `scope` và `occurrenceKey` |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/calendar/calendar.routes.ts` | Endpoint `/calendar/*`, `requireRole(USER)`, validate Zod |
| `be/src/modules/calendar/calendar.controller.ts` | `list`, `create`, `detail`, `update`, `remove` |
| `be/src/modules/calendar/calendar.service.ts` | `listCalendars` (sinh lần xuất hiện + áp ngoại lệ), `createCalendar`, `getCalendar`, `updateCalendar` (`updateThis` / `updateFuture`), `deleteCalendar` — mọi truy vấn lọc `userId` |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/calendar/components/CalendarPage.tsx` | Trang Lịch: chuyển Tháng/Tuần, lùi/tiến kỳ, mở form tạo, mở chi tiết |
| `fe/src/features/calendar/components/MonthCalendarGrid.tsx` | Lưới tháng; nhiều lịch trong một ô mà không đổi kích thước ô, có "+N" |
| `fe/src/features/calendar/components/WeekCalendarGrid.tsx` | Lưới tuần theo giờ |
| `fe/src/features/calendar/components/DayEventsDialog.tsx` | Danh sách mọi lịch của một ngày (khi ô tháng không đủ chỗ) |
| `fe/src/features/calendar/components/CalendarDetailDialog.tsx` | Xem chi tiết một lần, nút sửa / xoá |
| `fe/src/features/calendar/components/CalendarFormDialog.tsx` | Form tạo/sửa: tiêu đề, ghi chú, thời gian, kiểu lặp, ngày kết thúc chuỗi |
| `fe/src/features/calendar/components/CalendarScopeDialog.tsx` | Hỏi phạm vi khi sửa/xoá lịch lặp: "Chỉ lịch này" hay "Tất cả lịch còn lại" |
| `fe/src/features/calendar/calendar.utils.ts` | Tiện ích ngày giờ phía giao diện: đầu ngày, đầu tuần (thứ Hai), đổi qua lại `datetime-local`, kiểm giao ngày, thời lượng |
| `fe/src/features/calendar/calendar.types.ts` | Kiểu dùng riêng ở giao diện lịch |
| `fe/src/features/calendar/calendar.api.ts` | Hàm gọi `/calendar/*` |
| `fe/src/features/calendar/calendar.hooks.ts` | `calendarKeys`; `useCalendars({from, to})`, `useCreateCalendar`, `useUpdateCalendar`, `useDeleteCalendar` (làm mới `calendarKeys`) |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/calendar/calendar-occurrences.ts` | `generateCalendarOccurrences` (sinh lần xuất hiện theo múi giờ), `zonedDateTimeToUtc` |
| `shared/src/schemas/calendar.schema.ts` | Schema tạo, sửa, xoá, query khoảng, chi tiết; giới hạn độ dài; kiểu `CalendarRow`, `CalendarOccurrence` |
| `shared/src/constants/enums.ts` | `CalendarRecurrence`, `CalendarScope` |

## 8. Luồng lấy dữ liệu — mở xem tháng

1. `CalendarPage` tính khoảng hiển thị của tháng (kể cả ngày tháng trước/sau trên lưới), gọi
   `useCalendars({from, to})`.
2. `GET /calendar?from=&to=` → `calendar.service.listCalendars(userId, timezone, query)`.
3. Service đọc `personal_calendars` + `personal_calendar_exceptions` của người dùng, sinh lần xuất
   hiện, áp ngoại lệ, trả mảng `CalendarOccurrence`.
4. `MonthCalendarGrid` xếp lần xuất hiện vào ô ngày.

## 9. Liên quan

Không ảnh hưởng tính năng học tập nào — cố ý.
