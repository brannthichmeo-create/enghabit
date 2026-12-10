# 5. Nhật ký hoạt động và chuỗi ngày

> **Màn hình:** không có màn riêng — kết quả hiện ở thanh trên cùng (chuỗi ngày), Tổng quan, Báo
> cáo, Bảng xếp hạng · **Module BE:** `activity-logs` (không có router, chỉ cho module khác gọi) ·
> **Cờ tính năng:** không có · **Đặc tả sâu:** `docs/logic-nghiep-vu/activity-logs.md`

## 1. Mục đích

Đây là **trục trung tâm** của hệ thống. Mọi hành động học được ghi thành một dòng `activity_logs`,
và mọi con số về việc học — chuỗi ngày, XP, cấp độ, thống kê, bảng xếp hạng, tiến độ mục tiêu,
nhiệm vụ ngày, quyết định có nhắc hay không — đều **suy ra** từ bảng này.
`recordActivity()` là **lối duy nhất** được ghi vào `activity_logs` và `user_streaks`.

## 2. Nghiệp vụ và logic

### 2.1 Bốn loại hoạt động

| Loại (`ActivityType`) | Sinh bởi | Khi nào | XP |
| --- | --- | --- | --- |
| `VOCAB_LEARNED` | Học / Ôn tập | Trả lời một thẻ **chưa từng học** | 8 |
| `FLASHCARD_REVIEWED` | Học / Ôn tập | Trả lời một thẻ **đã có lịch ôn** | 4 |
| `QUIZ_COMPLETED` | Học | Kết thúc một phiên Học (`dedupe_key = SESSION:<sessionKey>`) | 20 |
| `HABIT_CHECKIN` | Thói quen | Check-in thói quen tự tích — **tối đa một dòng mỗi ngày** (`dedupe_key = HABIT_CHECKIN:<ngày>`) | 12 |

Tên enum giữ theo thiết kế cũ (`QUIZ_COMPLETED` giờ nghĩa là "hoàn thành một phiên Học") vì bảng
còn dữ liệu cũ mang các giá trị này — **không đổi tên**.

### 2.2 Ghi một hoạt động — `recordActivity(input)`

1. `occurredAt = now()` (UTC), `today = toLocalDate(now, timezone của người học)`.
2. `localDate = input.localDate ?? today` (chỉ check-in bù thói quen mới truyền ngày quá khứ).
3. Trong **một transaction** (tự mở hoặc dùng `tx` người gọi truyền vào):
   - ghi dòng `activity_logs`;
   - `localDate` là hôm nay → cập nhật chuỗi bằng `applyActivity` (nhanh, cộng dồn);
   - `localDate` là ngày quá khứ → `recomputeStreak`: dựng lại chuỗi từ **toàn bộ** ngày có hoạt
     động + ngày được vật phẩm bù, vì ghi bù có thể vá một quãng đứt ở giữa.
4. Sau khi commit (chỉ khi transaction do chính hàm mở): kiểm tiến độ mục tiêu, tạo thông báo
   `GOAL_ACHIEVED` cho mục tiêu vừa đạt và **tự kết thúc** mục tiêu có điểm đích (chuỗi N ngày,
   cộng dồn). Lỗi ở bước này chỉ ghi log.

### 2.3 Quy tắc chuỗi ngày (`shared/src/streak/streak.ts`)

| Hàm | Quy tắc |
| --- | --- |
| `applyActivity` | Cùng ngày → không đổi. Ngày kế tiếp → +1. Cách > 1 ngày → về 1 |
| `applyFrozenDay` | Ngày được vật phẩm bù: **nối mạch nhưng không cộng ngày** |
| `computeStreak` | Dựng lại chuỗi từ đầu từ danh sách ngày học + ngày được bù |
| `displayStreak` | Chuỗi hiển thị: không học hôm nay lẫn hôm qua thì hiện **0**, dù bảng cache còn số cũ |
| `freezableDate` | Ngày vật phẩm cứu được: chỉ khi lỡ **đúng một ngày** |

### 2.4 Quy ước "một ngày học"

- Mọi mốc thời gian lưu UTC; mỗi dòng có thêm `local_date` (kiểu DATE) = ngày theo múi giờ người
  học lúc ghi, tính một lần ở backend.
- Mọi thống kê ngày/tuần/tháng **gom theo `local_date`**, không đổi múi giờ trong SQL.
- `user_streaks` chỉ là **cache dẫn xuất**: luôn tái tạo được 100% từ `activity_logs` +
  `streak_freezes`. Sai thì chạy `pnpm --filter @enghabit/be db:recompute-streak [-- <userId>]`,
  **không sửa tay**.

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `activity_logs` | Nguồn sự thật: `user_id`, `type`, `ref_id`, `value`, `occurred_at` (UTC), `local_date`, `dedupe_key` (unique theo người) |
| `user_streaks` | Cache: `current_streak`, `longest_streak`, `last_active_date` |
| `streak_freezes` | Đọc: ngày đã được vật phẩm bù (xem [11](11-phan-thuong.md)) |
| `goals`, `notifications` | Ghi gián tiếp: tự kết thúc mục tiêu, thông báo đạt mục tiêu |

## 4. API

Không có endpoint riêng. Chuỗi ngày đọc qua `GET /statistics/streak` ([06](06-tong-quan-thong-ke-bao-cao.md)).

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/activity-logs/activity-log.service.ts` | `recordActivity` (ghi + cập nhật chuỗi + chúc mừng mục tiêu), `recomputeStreak`, `listActiveDates` |
| `be/prisma/scripts/recompute-streak.ts` | Script chạy tay tính lại chuỗi cho một hoặc mọi người dùng — gọi lại đúng `recomputeStreak` |
| `be/src/modules/goals/goal.service.ts` | `getProgress`, `finishGoal` — được gọi sau khi ghi để chúc mừng và tự kết thúc mục tiêu |
| `be/src/modules/notifications/notification.service.ts` | `createNotification` — thông báo `GOAL_ACHIEVED` |

Nơi gọi `recordActivity`: `study.service.ts` (trả lời thẻ, kết thúc phiên) và `habit.service.ts`
(check-in). Không module nào khác được ghi bảng này.

## 6. File frontend

Không có thư mục riêng. Kết quả hiện qua:

| File | Tác dụng |
| --- | --- |
| `fe/src/shared/components/AppLayout.tsx` | Thanh trên cùng: chuỗi ngày (`useStreak`) và cấp độ (`useLevel`) — chỉ gọi với người học |
| `fe/src/features/statistics/statistics.hooks.ts` | `useStreak`, `useLevel` đọc từ `/statistics/*` |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/streak/streak.ts` | `applyActivity`, `applyFrozenDay`, `computeStreak`, `displayStreak`, `freezableDate` — **định nghĩa duy nhất** của chuỗi ngày; BE tính chính thức, FE hiển thị |
| `shared/src/date/local-date.ts` | `toLocalDate`, cộng/trừ ngày, so sánh ngày, đầu tuần |
| `shared/src/level/level.ts` | `xpFromActivityCounts` (bảng XP ở mục 2.1), `levelFromXp` |
| `shared/src/constants/enums.ts` | `ActivityType` |

## 8. Luồng dữ liệu

```mermaid
flowchart LR
    A["study.service<br/>habit.service"] -->|recordActivity| B["activity-log.service"]
    B --> C[("activity_logs")]
    B --> D[("user_streaks")]
    B -->|sau commit| E["goal.service.getProgress"]
    E -->|đạt| F["notification.service<br/>GOAL_ACHIEVED"]
    C -->|đọc lại mỗi lần| G["Thống kê, XP, Bảng xếp hạng,<br/>Mục tiêu, Nhiệm vụ, Cron nhắc"]
```

## 9. Liên quan

Gần như mọi tính năng học tập: [04](04-hoc-on-tap-noi-tu.md), [06](06-tong-quan-thong-ke-bao-cao.md),
[07](07-muc-tieu.md), [08](08-thoi-quen.md), [11](11-phan-thuong.md), [13](13-bang-xep-hang.md),
[18](18-thong-bao-nhac-nho.md).
