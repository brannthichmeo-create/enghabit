# 6. Tổng quan, thống kê và Báo cáo

> **Màn hình:** `/` (Tổng quan của người học), `/report` (Báo cáo); chuỗi ngày và cấp độ trên thanh
> trên cùng · **Module BE:** `statistics` · **Cờ tính năng:** Tổng quan **không có cờ** (luôn chạy);
> riêng `/statistics/report` chịu `REPORT` · **Ai dùng:** người học ·
> **Đặc tả sâu:** `docs/logic-nghiep-vu/statistics.md`

## 1. Mục đích

Module **chỉ đọc**: biến `activity_logs` thành những con số người học nhìn thấy — chuỗi ngày, XP,
cấp độ, biểu đồ, lịch hoạt động, sáu chỉ số học tập và báo cáo có chấm điểm hiệu quả. Không có
bảng tổng hợp: mọi số tính lúc đọc nên không bao giờ lệch với nguồn.

## 2. Nghiệp vụ và logic

### 2.1 Trang Tổng quan gồm những gì

| Khối | Nguồn dữ liệu |
| --- | --- |
| Lời chào theo giờ và lời nhắc theo chuỗi (`WelcomeBanner`) | `/statistics/streak` |
| Thẻ chính: chuỗi ngày, cấp độ, XP còn thiếu, linh vật đang dùng (`HeroCard`) | `/statistics/streak`, `/statistics/level`, kho vật phẩm |
| Hôm nay: thẻ cần ôn, thói quen cần làm | `/study/due-count`, `/habits` |
| Điểm danh, nhiệm vụ ngày, vật phẩm giữ chuỗi | `/rewards` ([11](11-phan-thuong.md)) |
| Tiến độ mục tiêu | `/goals/progress` ([07](07-muc-tieu.md)) |
| Biểu đồ hoạt động theo ngày / tuần / tháng | `/statistics/summary?range=` |
| Lịch hoạt động kiểu ô màu | `/statistics/calendar?months=` |
| **Chỉ số học tập** (`InsightsSection`, 6 ô) | `/study/insights`, `/statistics/insights`, `/leaderboard/me` |

Khối nào thuộc tính năng đang tắt thì không hiện và **không gọi API** của nó.

### 2.2 Các phép tính

| Số liệu | Cách tính |
| --- | --- |
| Tổng quan theo khoảng | `day` = 7 ngày gần nhất, `week` = từ thứ Hai, `month` = từ ngày 1. Gom `activity_logs` theo `(local_date, type)`, **điền ngày trống bằng 0** để biểu đồ liền mạch |
| Chuỗi ngày | Đọc cache `user_streaks` qua `displayStreak`: không học hôm nay lẫn hôm qua thì hiện 0. Trả thêm `isAlive` và `deadline` (ngày cuối phải học để giữ chuỗi) |
| XP và cấp độ | XP = 4 × ôn thẻ + 8 × học thẻ mới + 12 × check-in thói quen + 20 × phiên Học (tính trên **toàn bộ** lịch sử). Lên cấp 2 cần 100 XP, mỗi cấp sau cần thêm 60 XP so với cấp trước; trần cấp 200. `getLevelsFor(userIds)` tính cấp **nhiều người bằng một truy vấn** cho bảng xếp hạng, cộng đồng, quản trị |
| Lịch hoạt động | Mỗi ngày một ô, 4 mức đậm nhạt theo **phân vị** 25/50/75% của những ngày có học — một ngày đột biến không kéo mọi ngày khác về mức nhạt |
| Chỉ số học tập | Vốn từ theo trạng thái nhớ, lịch ôn 7 ngày tới, độ chính xác trắc nghiệm (từ `card_reviews`); **tuần này so với cùng số ngày tuần trước**; giờ học hiệu quả nhất (đổi `occurred_at` sang giờ người học bằng `localHourOf` trong code); hạng tuần (xếp bằng chính hàm của bảng xếp hạng) |

### 2.3 Báo cáo — `/report`

1. Người học chọn khoảng ngày (có sẵn mốc 7 ngày, 30 ngày, tháng này…); mốc cuối cắt về hôm nay,
   tối đa 366 ngày.
2. Tính song song: số liệu từng ngày của khoảng, của **kỳ liền trước cùng độ dài**, mục tiêu đang
   theo dõi giao với khoảng, các ngày được vật phẩm bù.
3. Chuỗi dài nhất trong khoảng = `computeStreak(ngày học, ngày được bù)`.
4. Mỗi mục tiêu: quy đổi chỉ tiêu sang cả khoảng (`expectedForRange`) rồi so với số đạt được. Mục
   tiêu cộng dồn không có hạn bị loại (không chia được chỉ tiêu).
5. **Điểm hiệu quả** = 60% tỷ lệ ngày có học + 40% tỷ lệ đạt mục tiêu (không có mục tiêu thì 100%
   theo tỷ lệ ngày học). Xếp loại: ≥ 80 Xuất sắc, ≥ 60 Tốt, ≥ 40 Khá, còn lại Thấp.
6. Trả thêm ngày học nhiều nhất, XP kỳ này và kỳ trước.

## 3. Dữ liệu

Chỉ đọc: `activity_logs` (mọi số liệu), `user_streaks` (chuỗi), `goals` (báo cáo),
`streak_freezes` (ngày được bù). Chỉ số học tập đọc thêm `user_vocab_progress`, `card_reviews` qua
module `study`.

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /statistics/summary?range=day\|week\|month` | Số liệu biểu đồ |
| `GET /statistics/streak` | Chuỗi hiện tại, dài nhất, còn sống không, hạn chót |
| `GET /statistics/level` | XP, cấp độ, XP tới cấp sau |
| `GET /statistics/calendar?months=` | Lịch hoạt động |
| `GET /statistics/insights` | So sánh tuần, giờ học |
| `GET /statistics/report?from=&to=` | Báo cáo (cờ `REPORT`) |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/statistics/statistics.routes.ts` | Endpoint `/statistics/*`, `requireRole(USER)`; gắn `requireFeature(REPORT)` riêng trên `/report` |
| `be/src/modules/statistics/statistics.controller.ts` | `summary`, `streak`, `level`, `calendar`, `insights`, `report` |
| `be/src/modules/statistics/statistics.service.ts` | `getSummary`, `getDailyStats` (gom theo ngày, điền 0), `getStreak`, `getLevel`, `getLevelsFor`, `getActivityCalendar`, `getInsights`, `getLearningReport` |
| `be/src/modules/study/study.service.ts` | `getInsights` — ba ô chỉ số về thẻ |
| `be/src/modules/leaderboard/leaderboard.service.ts` | `getMyWeeklyStanding` — ô hạng tuần |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/statistics/components/DashboardPage.tsx` | Trang Tổng quan: ghép mọi khối ở mục 2.1; chọn khoảng biểu đồ; `TodayCard`, `ReviewRow`, `HabitsRow`, `GoalCard` |
| `fe/src/features/statistics/components/WelcomeBanner.tsx` | Lời chào theo giờ địa phương và câu động viên theo trạng thái chuỗi |
| `fe/src/features/statistics/components/HeroCard.tsx` | Thẻ chuỗi ngày + cấp độ + linh vật mua ở Cửa hàng đang dùng (`EquippedMascot`) |
| `fe/src/features/statistics/components/InsightsSection.tsx` | Sáu ô chỉ số: vốn từ, lịch ôn 7 ngày, độ chính xác, tuần này so với tuần trước, hạng tuần, giờ học |
| `fe/src/features/statistics/components/ReportPage.tsx` | Trang Báo cáo: chọn khoảng, thẻ điểm hiệu quả, so với kỳ trước, đối chiếu mục tiêu, biểu đồ |
| `fe/src/features/statistics/statistics.api.ts` | Hàm gọi `/statistics/*` |
| `fe/src/features/statistics/statistics.hooks.ts` | `statisticsKeys`; `useStatsSummary`, `useStreak`, `useLevel`, `useActivityCalendar`, `useLearningInsights`, `useLearningReport` |
| `fe/src/features/rewards/components/DailyRewards.tsx` | `DailyRewardRows`, `StreakFreezeStrip` nhúng vào Tổng quan |
| `fe/src/shared/components/ActivityChart.tsx`, `ActivityCalendar.tsx`, `ProgressRing.tsx` | Biểu đồ, lịch ô màu, vòng tiến độ |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/level/level.ts` | `XP_PER_ACTIVITY`, `xpFromActivityCounts`, `levelFromXp`, `xpForLevel`, `totalXpForLevel` — dùng chung với bảng xếp hạng |
| `shared/src/streak/streak.ts` | `displayStreak`, `computeStreak` |
| `shared/src/report/report.ts` | `MAX_REPORT_DAYS`, `GOAL_ACTIVITY_TYPE`, `isCumulativeGoal`, `expectedForRange`, `effectivenessScore`, `evaluateEffectiveness` |
| `shared/src/statistics/insights.ts` | `localHourOf`, `bestHourOf`, `percentChange` và ngưỡng của chỉ số học tập |
| `shared/src/schemas/statistics.schema.ts` | Schema query (khoảng, số tháng, từ–đến) và kiểu `StatsSummary`, `StreakSummary`, `LevelSummary`, `LearningReport`, `LearningInsights` |

## 8. Luồng lấy dữ liệu

### 8.1 Biểu đồ Tổng quan

1. `DashboardPage` gọi `useStatsSummary(range)` → `GET /statistics/summary?range=week`.
2. `statistics.service.getSummary` tính mốc bắt đầu theo múi giờ người học, gọi `getDailyStats`:
   `activity_logs.groupBy({ by: [localDate, type], where: { userId, localDate ≥ from } })`.
3. Điền đủ ngày bằng 0, cộng tổng theo loại, trả kèm chuỗi ngày.
4. `ActivityChart` vẽ cột chồng theo bốn loại hoạt động.

### 8.2 Báo cáo

1. `ReportPage` → `useLearningReport({from, to})` → `GET /statistics/report`.
2. Guard `requireFeature(REPORT)` → `getLearningReport` chạy song song bốn truy vấn (mục 2.3), tính
   điểm hiệu quả bằng hàm của `shared/report`.

## 9. Liên quan

Mọi số ở đây đổi khi có hoạt động học mới → [04](04-hoc-on-tap-noi-tu.md), [08](08-thoi-quen.md).
Cấp độ dùng lại ở [13](13-bang-xep-hang.md), [16](16-cong-dong.md), [21](21-quan-tri-he-thong.md).
