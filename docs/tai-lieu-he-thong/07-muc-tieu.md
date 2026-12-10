# 7. Mục tiêu

> **Màn hình:** `/goals`; tiến độ còn hiện ở Tổng quan và Báo cáo · **Module BE:** `goals` ·
> **Cờ tính năng:** `GOALS` · **Ai dùng:** người học · **Đặc tả sâu:** `docs/logic-nghiep-vu/goals.md`

## 1. Mục đích

Người học đặt chỉ tiêu ("học 20 từ mỗi ngày", "1500 từ trước Tết", "giữ chuỗi 30 ngày") và theo
dõi đã đạt bao nhiêu, có kịp hạn không. Mục tiêu là **ĐÍCH** (có hạn); thói quen là **VIỆC LẶP LẠI**
để tới đích — một thói quen gắn được vào một mục tiêu. Module **không lưu tiến độ**: tiến độ luôn
tính lại từ `activity_logs` (hoặc từ chuỗi ngày) mỗi lần đọc.

## 2. Nghiệp vụ và logic

### 2.1 Loại và chu kỳ

| Loại (`GoalType`) | Đo bằng | Tên hiển thị (theo chu kỳ) |
| --- | --- | --- |
| `VOCAB_PER_DAY` | Đếm `VOCAB_LEARNED` | Số từ vựng học (mỗi ngày / mỗi tuần / tổng) |
| `MINUTES_PER_DAY` | Đếm `FLASHCARD_REVIEWED` | Số lượt ôn tập |
| `LESSONS_PER_WEEK` | Đếm `QUIZ_COMPLETED` | Số phiên học |
| `STREAK_TARGET` | Chuỗi hiện tại | Giữ chuỗi N ngày |

- Ba loại đếm được đi với cả ba chu kỳ: `DAILY` (mỗi ngày), `WEEKLY` (từ thứ Hai), `TOTAL` (cộng
  dồn từ ngày bắt đầu). `STREAK_TARGET` không đi với `TOTAL`.
- **Tên enum là lịch sử, không phải nghĩa.** Tên hiển thị luôn lấy qua `goalName(type, period)`.

### 2.2 Vòng đời

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: Tạo
    ACTIVE --> TamDung: Tạm dừng (paused_at)
    TamDung --> ACTIVE: Tiếp tục — hạn lùi đúng số ngày đã dừng
    ACTIVE --> COMPLETED: Bấm "Đã đạt" hoặc tự động khi đạt (chuỗi / cộng dồn)
    ACTIVE --> ARCHIVED: Bấm "Thôi theo dõi"
    COMPLETED --> [*]
    ARCHIVED --> [*]
```

| Thao tác | Quy tắc |
| --- | --- |
| Tạo | Hạn (`end_date`, tuỳ chọn) không ở quá khứ, không trước ngày bắt đầu |
| Sửa | Chỉ sửa **chỉ tiêu và hạn**. Mục tiêu đã kết thúc không sửa được. Mục tiêu quá hạn còn `ACTIVE` hiện nhãn "Đã hết hạn" + nút **Gia hạn** (chính là sửa hạn) |
| Kết thúc | Chốt `end_date` về hôm nay (nếu hạn còn ở phía trước). **Không mở lại được** |
| Tạm dừng | Là cột `paused_at`, không phải giá trị `status`. Chỉ khi đang trong hạn. Mục tiêu tạm dừng không được đo, không được chúc mừng |
| Tự hoàn thành | Mục tiêu có điểm đích (`STREAK_TARGET`, chu kỳ `TOTAL`) tự chuyển `COMPLETED` ngay khi đạt — để `ACTIVE` thì mỗi ngày học tiếp lại một thông báo "Đã đạt mục tiêu!" |

### 2.3 Tiến độ — `GET /goals/progress`

1. Lấy mục tiêu `ACTIVE`, không tạm dừng, đang có hiệu lực (`isGoalInEffect`: đã tới ngày bắt đầu,
   chưa qua hạn).
2. Kỳ đo: hôm nay (`DAILY`), từ thứ Hai (`WEEKLY`), từ ngày bắt đầu (`TOTAL`).
3. Đếm `activity_logs` đúng loại trong kỳ theo `local_date`; `STREAK_TARGET` lấy chuỗi hiện tại.
4. Trả `currentValue`, `completionRate` (trần 100%), `isCompleted`, và `forecast` (chỉ với `TOTAL`).

### 2.4 Dự báo ngày đạt (mục tiêu cộng dồn) — `forecastGoal`

| Trường | Cách tính |
| --- | --- |
| `dailyPace` | Tổng đã làm ÷ số ngày từ ngày bắt đầu tới hôm nay |
| `projectedDate` | Hôm nay + phần còn thiếu ÷ tốc độ |
| `requiredPerDay` | Phần còn thiếu ÷ số ngày còn lại tới hạn |
| `onTrack` | Ngày dự báo ≤ hạn |

### 2.5 Thông báo đạt mục tiêu

Không nằm ở module này: sau mỗi lần ghi hoạt động, `activity-logs` gọi `getProgress` và tạo
`GOAL_ACHIEVED`, khoá chống trùng theo kỳ (`<goalId>:<ngày>` hoặc `<goalId>:<thứ Hai>`), mục tiêu
có điểm đích dùng `<goalId>:FINAL` (xem [05](05-nhat-ky-hoat-dong-chuoi-ngay.md)).

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `goals` | `type`, `target_value`, `period`, `start_date`, `end_date`, `status` (ACTIVE/COMPLETED/ARCHIVED), `paused_at` |
| `activity_logs` | Đọc để đếm tiến độ |
| `user_streaks` | Đọc (qua `statistics.getStreak`) cho mục tiêu chuỗi |
| `habits` | `habits.goal_id` — thói quen phục vụ mục tiêu; xoá mục tiêu chỉ mất liên kết |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /goals` | Mọi mục tiêu (đang theo dõi và đã kết thúc) |
| `GET /goals/progress` | Tiến độ mục tiêu đang có hiệu lực |
| `POST /goals` | Tạo |
| `PATCH /goals/:id` | Sửa chỉ tiêu, hạn |
| `POST /goals/:id/finish` | Kết thúc (`outcome`: `COMPLETED` / `ARCHIVED`) |
| `POST /goals/:id/pause`, `POST /goals/:id/resume` | Tạm dừng / tiếp tục |
| `DELETE /goals/:id` | Xoá |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/goals/goal.routes.ts` | Endpoint `/goals/*`, `requireRole(USER)`, validate Zod; gọi thẳng service (module nhỏ, không có controller riêng) |
| `be/src/modules/goals/goal.service.ts` | `listGoals`, `createGoal`, `updateGoal`, `finishGoal`, `pauseGoal`, `resumeGoal` (lùi hạn), `deleteGoal`, `getProgress` (đếm `activity_logs`, gọi `forecastGoal`) |
| `be/src/modules/statistics/statistics.service.ts` | `getStreak` cho mục tiêu chuỗi; `getLearningReport` đối chiếu mục tiêu trong Báo cáo |
| `be/src/modules/activity-logs/activity-log.service.ts` | Chúc mừng và tự kết thúc mục tiêu khi đạt |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/goals/components/GoalsPage.tsx` | Trang Mục tiêu: form tạo/sửa, thẻ tiến độ (thanh tiến độ, dự báo, nhãn hết hạn, nút Gia hạn/Tạm dừng/Tiếp tục/Kết thúc), danh sách thói quen gắn dưới mỗi mục tiêu, khu **Đã kết thúc** |
| `fe/src/features/goals/goal.api.ts` | Hàm gọi `/goals/*` |
| `fe/src/features/goals/goal.hooks.ts` | `goalKeys`; `useGoals`, `useGoalProgress`, mutation tạo/sửa/kết thúc/tạm dừng/tiếp tục/xoá. Đổi trạng thái thì làm mới cả `goals`, `habits`, `statistics` |
| `fe/src/features/statistics/components/DashboardPage.tsx` | `GoalCard` — tiến độ mục tiêu trên Tổng quan |
| `fe/src/shared/lib/labels.ts` | `goalName(type, period)` |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/schemas/goal.schema.ts` | Schema tạo, sửa, kết thúc; kiểu `Goal`, `GoalProgress` |
| `shared/src/goal/goal-deadline.ts` | `isGoalInEffect`, `goalTimeline` (sắp bắt đầu / đang chạy / hết hạn) |
| `shared/src/goal/goal-forecast.ts` | `forecastGoal` |
| `shared/src/report/report.ts` | `GOAL_ACTIVITY_TYPE` (loại mục tiêu → loại hoạt động), `expectedForRange` |

## 8. Luồng lấy dữ liệu — xem tiến độ

1. `GoalsPage` gọi `useGoals()` và `useGoalProgress()` song song.
2. `GET /goals/progress` → `goal.service.getProgress(userId, timezone)`.
3. Service lọc mục tiêu đang có hiệu lực, với mỗi mục tiêu đếm
   `activity_logs.count({ userId, type, localDate ∈ kỳ })` (hoặc gọi `getStreak`).
4. Mục tiêu `TOTAL` gắn thêm `forecastGoal(...)`. FE ghép tiến độ vào thẻ theo `goalId`.

## 9. Liên quan

Thói quen gắn mục tiêu → [08](08-thoi-quen.md). Báo cáo đối chiếu mục tiêu →
[06](06-tong-quan-thong-ke-bao-cao.md). Trợ lý AI đọc tiến độ qua công cụ `get_goals_progress` → [19](19-tro-ly-ai.md).
