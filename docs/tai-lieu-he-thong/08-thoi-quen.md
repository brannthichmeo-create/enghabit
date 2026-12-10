# 8. Thói quen

> **Màn hình:** `/habits`; thói quen cần làm hôm nay còn hiện ở Tổng quan, thói quen gắn mục tiêu
> hiện dưới thẻ mục tiêu ở `/goals` · **Module BE:** `habits` · **Cờ tính năng:** `HABITS` ·
> **Ai dùng:** người học, cron nhắc nhở · **Đặc tả sâu:** `docs/logic-nghiep-vu/habits.md`

## 1. Mục đích

Cho người học đặt **việc học lặp lại theo lịch** và đánh dấu khi làm xong. Có hai kiểu:

- **Tự tích** — việc ngoài ứng dụng ("Nghe podcast 15 phút"). Người học bấm Check-in; check-in ghi
  `activity_logs` nên giữ được chuỗi ngày và cộng XP. Đây là điểm khác cốt lõi với Việc cần làm.
- **Tự động** (`auto_activity` có giá trị) — bám theo một loại hoạt động học trong app ("Ôn 20 thẻ
  mỗi ngày"). Không có nút check-in: trạng thái chấm thẳng từ `activity_logs`.

## 2. Nghiệp vụ và logic

### 2.1 Cấu hình một thói quen

| Trường | Quy tắc |
| --- | --- |
| `frequency` | `DAILY` — mỗi ngày; `CUSTOM` — các thứ chọn trong `custom_days` (ISO 1–7); `WEEKLY` — làm hôm nào cũng được, đủ `times_per_week` lần là xong tuần |
| `auto_activity` | Null = tự tích; hoặc `VOCAB_LEARNED` / `FLASHCARD_REVIEWED` / `QUIZ_COMPLETED` |
| `target_amount`, `unit` | Lượng mỗi lần (≤ 1000) và đơn vị tự đặt ("phút", "trang"). Thói quen tự động có đơn vị cố định (từ / thẻ / phiên) |
| `min_amount` | Mức tối thiểu cho ngày bận, nhỏ hơn `target_amount` |
| `reminder_time` | Giờ nhắc riêng của thói quen này |
| `goal_id` | Mục tiêu mà thói quen phục vụ (chỉ mục tiêu `ACTIVE` của chính mình) |
| `is_active` | `false` = tạm dừng: không nhắc, không check-in, lịch sử giữ nguyên |

### 2.2 Chấm một ngày — `habitDayLevel`

| Lượng đã làm | Mức | Hiển thị ở dải 7 ngày |
| --- | --- | --- |
| Không có lượng, hoặc ≥ `target_amount` | `FULL` — xong | Ô **tô kín** |
| ≥ `min_amount` | `MINIMUM` — **vẫn tính là đã làm** | Ô **chỉ có viền** (khác ở hình, không chỉ ở màu) |
| Thấp hơn | Chưa đủ | Trống |

Thói quen tự động: lượng = số dòng `activity_logs` loại đó trong ngày.

### 2.3 Check-in (thói quen tự tích)

1. Kiểm chủ sở hữu; thói quen tạm dừng hoặc tự động → 400.
2. Ngày check-in mặc định hôm nay; được **bù trong 7 ngày gần nhất**, không được ở tương lai.
3. Lượng mặc định = `target_amount`; dưới mức tối thiểu → 400. Đã check-in ngày đó → 409.
4. Transaction: ghi `habit_check_ins` (kèm lượng, ghi chú); nếu **ngày đó chưa có dòng
   `HABIT_CHECKIN`** thì `recordActivity(HABIT_CHECKIN, dedupeKey = HABIT_CHECKIN:<ngày>)`.

**Mỗi ngày chỉ một dòng `HABIT_CHECKIN` dù tích bao nhiêu thói quen**: tích tay là việc app không
kiểm được — mười thói quen "abc" không được thành 120 XP/ngày. Một dòng vẫn đủ giữ chuỗi và làm
nhiệm vụ "Check-in 1 thói quen". Check-in bù làm `recordActivity` dựng lại chuỗi từ đầu.

### 2.4 Tỷ lệ hoàn thành và "đã xong kỳ này"

- Tỷ lệ = số ngày đạt ít nhất mức tối thiểu ÷ số lần **đến hạn** trong khoảng (`DAILY`: số ngày;
  `WEEKLY`: số tuần × `times_per_week`; `CUSTOM`: số ngày rơi vào thứ đã chọn).
- `isHabitPeriodDone` là **một cách hiểu duy nhất** cho dải 7 ngày (FE), tỷ lệ (BE) và cron nhắc nhở.

### 2.5 Nhắc theo giờ

Cron nhắc nhở có lượt riêng cho `reminder_time`: tới giờ, hôm nay là ngày đến hạn, **chính thói
quen đó chưa xong trong kỳ** → gửi "Đến giờ: <tên>". Khác lời nhắc chung, người đã học trong app vẫn
được nhắc việc riêng họ tự đặt giờ. Chi tiết ở [18](18-thong-bao-nhac-nho.md).

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `habits` | Cấu hình thói quen (mục 2.1) |
| `habit_check_ins` | Chỉ thói quen tự tích: mỗi thói quen mỗi ngày một dòng (`amount`, `note`) |
| `activity_logs` | Ghi `HABIT_CHECKIN` (≤ 1 dòng/ngày); đọc để chấm thói quen tự động |
| `goals` | Kiểm mục tiêu được gắn |

Xoá thói quen cascade `habit_check_ins`, **giữ nguyên `activity_logs`** — XP và chuỗi đã có không mất.

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /habits` | Danh sách kèm `checkedInToday`, `todayAmount`, `recentDays` (7 ngày), `goal` |
| `POST /habits`, `PATCH /habits/:id`, `DELETE /habits/:id` | Tạo / sửa (gửi `null` để xoá trường) / xoá |
| `POST /habits/:id/check-in` | Check-in (có thể kèm `date`, `amount`, `note`) |
| `GET /habits/:id/check-ins` | Lịch sử check-in |
| `GET /habits/:id/completion-rate` | Tỷ lệ hoàn thành trong khoảng |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/habits/habit.routes.ts` | Endpoint `/habits/*`, `requireRole(USER)`, validate Zod |
| `be/src/modules/habits/habit.controller.ts` | `list`, `create`, `update`, `remove`, `checkIn`, `listCheckIns`, `completionRate` |
| `be/src/modules/habits/habit.service.ts` | `listHabits` (`loadHabitDays`: **hai truy vấn** cho cả danh sách — `habit_check_ins` cho loại tự tích, `groupBy activity_logs` cho loại tự động), `createHabit`/`updateHabit` (`normalizeConfig` dọn trường vô nghĩa, kiểm lượng trên bản đã gộp), `checkIn`, `getCompletionRate`, `isHabitDoneThisPeriod` (cron dùng), `toSchedule` |
| `be/src/jobs/reminder.job.ts` | Lượt nhắc theo `reminder_time` |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/habits/components/HabitsPage.tsx` | Trang Thói quen: danh sách thẻ, dải 7 ngày (bấm ô để check-in bù hoặc đọc ghi chú), nút Check-in một chạm hoặc hộp nhập lượng + ghi chú; thói quen tự động có nút Học ngay / Ôn ngay |
| `fe/src/features/habits/components/HabitForm.tsx` | Form tạo/sửa: tần suất, thứ trong tuần, kiểu tự tích/tự động, lượng, mức tối thiểu, đơn vị, giờ nhắc, mục tiêu gắn |
| `fe/src/features/habits/habit.api.ts` | Hàm gọi `/habits/*`, kiểu `Habit` |
| `fe/src/features/habits/habit.hooks.ts` | `habitKeys`; `useHabits`, `useCreateHabit`, `useUpdateHabit`, `useDeleteHabit`, `useCheckInHabit` (làm mới `habits` + `statistics`), `useHabitCheckIns`, `useCompletionRate` |
| `fe/src/features/statistics/components/DashboardPage.tsx` | `HabitsRow` — thói quen cần làm hôm nay trên Tổng quan |
| `fe/src/features/goals/components/GoalsPage.tsx` | Hiện thói quen dưới mục tiêu được gắn |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/habit/habit-schedule.ts` | `HABIT_AUTO_ACTIVITIES`, `habitDayLevel`, `habitAmountsError`, `isScheduledDay`, `habitPeriodStart`, `isHabitPeriodDone`, `weeklyQuota`, `isoWeekday` — **một chỗ** cho BE, FE và cron |
| `shared/src/schemas/habit.schema.ts` | Schema tạo, sửa, check-in, query tỷ lệ |

## 8. Luồng lấy dữ liệu — check-in

1. `HabitsPage` → `useCheckInHabit().mutate({id, date?, amount?, note?})`.
2. `POST /habits/:id/check-in` → `habit.controller.checkIn` → `habit.service.checkIn`.
3. Service kiểm quy tắc (mục 2.3), mở transaction: ghi `habit_check_ins`; ngày đó chưa có
   `HABIT_CHECKIN` thì gọi `recordActivity` (ghi `activity_logs`, cập nhật hoặc dựng lại chuỗi).
4. FE làm mới `habitKeys` (dải 7 ngày tô lại) và `statisticsKeys` (chuỗi ngày trên thanh trên cùng).

## 9. Liên quan

[05](05-nhat-ky-hoat-dong-chuoi-ngay.md) (chuỗi ngày), [07](07-muc-tieu.md) (gắn mục tiêu),
[11](11-phan-thuong.md) (nhiệm vụ "Check-in 1 thói quen"), [18](18-thong-bao-nhac-nho.md) (nhắc theo giờ).
