# 9. Việc cần làm

> **Màn hình:** `/todos`, bảng thả xuống trên thanh trên cùng · **Module BE:** `todos` ·
> **Cờ tính năng:** `TODO` · **Ai dùng:** người học · **Đặc tả sâu:** `docs/ke-hoach-viec-can-lam.md`
>
> **Đang tạm ẩn:** mục trên sidebar và nút trên thanh trên cùng bị ẩn (`TẠM ẨN` trong `Sidebar.tsx`,
> `AppLayout.tsx`); route `/todos` và API vẫn chạy.

## 1. Mục đích

Sổ tay việc vặt trong ngày: ghi, đánh dấu xong, dời ngày, dọn việc đã xong. Đây là module **cô lập
nhất**: không gọi module nào, không ghi `activity_logs`, không sinh thông báo.

## 2. Nghiệp vụ và logic

| Quy tắc | Lý do |
| --- | --- |
| **Không ghi `activity_logs`** | Bấm tích một dòng không phải học. Ghi vào thì gõ "abc" rồi tích là đủ giữ chuỗi vô hạn |
| **Không có "việc lặp lại"** | Việc lặp theo lịch đã là Thói quen (thứ có ghi hoạt động). Hai cơ chế lặp là hai chỗ nhắc cùng một chuyện |
| Tối đa **50 việc mỗi ngày** | `MAX_TODOS_PER_DAY` |
| Xem hôm nay thì kèm khối **`overdue`** | Việc chưa xong của các ngày trước (tối đa 20, ngày gần nhất trước). Thiếu khối này thì việc quên hôm qua biến mất lặng lẽ. Ở giao diện nó nằm trong thẻ riêng — nó thuộc ngày khác |
| Danh sách **không đẩy việc xong xuống cuối** | Danh sách nhảy chỗ lúc vừa tích làm người dùng bấm nhầm dòng kế tiếp |
| `done_at` do **backend** đặt | Đồng hồ máy người dùng sai không làm dữ liệu sai. Bấm "xong" lần nữa không làm mới mốc |
| `DELETE /todos/done` khai báo **trước** `DELETE /todos/:id` | Express khớp theo thứ tự; đặt sau thì `done` bị hiểu là id |
| Ba chỗ hiện việc dùng **chung một khoá cache** `todoKeys.day(today)` | Trang, bảng thả xuống, huy hiệu đọc chung một ô cache nên không thể lệch và chỉ tốn một request |

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `todos` | `title` (≤ 200 ký tự), `local_date` (ngày việc thuộc về), `is_done`, `done_at` |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /todos?date=` | Việc của một ngày (mặc định hôm nay) + `overdue` khi xem hôm nay |
| `POST /todos` | Thêm |
| `PATCH /todos/:id` | Sửa tên, đánh dấu xong/chưa xong, dời ngày |
| `DELETE /todos/done?date=` | Xoá mọi việc đã xong của một ngày |
| `DELETE /todos/:id` | Xoá một việc |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/todos/todo.routes.ts` | Endpoint `/todos/*` (đúng thứ tự `/done` trước `/:id`), `requireRole(USER)` |
| `be/src/modules/todos/todo.controller.ts` | `list`, `create`, `update`, `remove`, `clearDone` |
| `be/src/modules/todos/todo.service.ts` | `listTodos` (kèm `overdue`), `createTodo` (trần 50/ngày), `updateTodo` (đặt `done_at`), `deleteTodo`, `clearDoneTodos` |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/todos/components/TodosPage.tsx` | Trang Việc cần làm: chọn ngày, ô thêm, danh sách, thẻ "Quá hạn", nút dọn việc đã xong |
| `fe/src/features/todos/components/TodoPopover.tsx` | Bảng thả xuống trên thanh trên cùng (đang ẩn): xem và tích việc hôm nay mà không rời màn đang mở |
| `fe/src/features/todos/components/TodoComposer.tsx` | Ô nhập thêm việc |
| `fe/src/features/todos/components/TodoItem.tsx` | Một dòng việc: tích xong, sửa tên, dời ngày, xoá |
| `fe/src/features/todos/todo.api.ts` | Hàm gọi `/todos/*` |
| `fe/src/features/todos/todo.hooks.ts` | `todoKeys`, `useTodayLocalDate` (hôm nay theo múi giờ người dùng), `useTodos`, `remainingCount`, mutation thêm/sửa/xoá/dọn |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/todo.schema.ts` | Schema thêm, sửa, query ngày; `MAX_TODOS_PER_DAY`; kiểu `TodoRow`, `TodoDay` |

## 8. Luồng lấy dữ liệu — tích xong một việc

1. `TodoItem` → `useUpdateTodo().mutate({id, isDone: true})`.
2. `PATCH /todos/:id` → `todo.service.updateTodo` kiểm chủ sở hữu, đặt `is_done = true`,
   `done_at = now()` nếu trước đó chưa xong.
3. Hook làm mới `todoKeys` → trang, bảng thả xuống, huy hiệu cùng cập nhật.

## 9. Liên quan

Không ảnh hưởng tính năng nào khác — cố ý.
