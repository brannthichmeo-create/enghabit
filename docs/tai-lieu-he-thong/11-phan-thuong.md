# 11. Phần thưởng: điểm danh, nhiệm vụ ngày, vật phẩm giữ chuỗi

> **Màn hình:** không có trang riêng — nằm trong Tổng quan (`/`); số xu trên thanh trên cùng ·
> **Module BE:** `rewards` + job `streak-freeze.job.ts` · **Cờ tính năng:** `REWARDS` ·
> **Ai dùng:** người học, cron · **Đặc tả sâu:** `docs/logic-nghiep-vu/rewards.md`

## 1. Mục đích

Động viên người học quay lại mỗi ngày bằng **xu** — đơn vị tách hẳn khỏi XP. Module là **nguồn thu
xu** (điểm danh, nhiệm vụ) và giữ **vật phẩm giữ chuỗi** — thứ duy nhất ngoài hoạt động học được
phép tác động lên chuỗi ngày.

## 2. Nghiệp vụ và logic

### 2.1 Bốn quy tắc nền

1. **Không ghi `activity_logs`.** Điểm danh và nhận thưởng không phải học. Ghi vào thì bấm một nút là
   đủ giữ chuỗi.
2. **Thưởng bằng xu, không bằng XP.** XP suy ra từ `activity_logs` nên không tặng thêm được. Xu có sổ
   cái riêng `coin_transactions`; **số dư = `SUM(amount)`**, không có cột số dư.
3. **Chống nhận trùng bằng ràng buộc unique của DB** (`userId + dedupeKey`), không bằng đọc-rồi-ghi:
   hai request bấm cùng lúc đều đọc thấy "chưa nhận" và sẽ cùng ghi.
4. **Tiến độ nhiệm vụ không lưu ở đâu** — chấm lại từ `activity_logs` của ngày đó mỗi lần đọc, và
   chấm lại lần nữa ở BE khi nhận thưởng (không tin số FE gửi lên).

### 2.2 Điểm danh

+**50 xu**, mỗi ngày (theo múi giờ người học) một lần; khoá `DAILY_CHECKIN:<ngày>`. Bấm lại → 409.

### 2.3 Ba nhiệm vụ ngày

| Nhiệm vụ | Đếm loại hoạt động hôm nay | Chỉ tiêu | Thưởng |
| --- | --- | --- | --- |
| Học 5 từ mới | `VOCAB_LEARNED` | 5 | 20 xu |
| Ôn 10 thẻ | `FLASHCARD_REVIEWED` | 10 | 20 xu |
| Check-in 1 thói quen | `HABIT_CHECKIN` | 1 | 20 xu |

Nhận thưởng: BE chấm lại → chưa đạt 400 → ghi +20 với khoá `MISSION:<id>:<ngày>` → trùng 409.

### 2.4 Mua vật phẩm giữ chuỗi

Giá **200 xu**, kho tối đa **3** vật phẩm chưa dùng. Trong **một transaction có `SELECT ... FOR
UPDATE` trên dòng người dùng**: kiểm kho, kiểm số dư, ghi dòng −200, tạo một dòng `streak_freezes`.
Không khoá dòng thì hai lần bấm cùng lúc đều thấy đủ tiền và số dư thành âm.

### 2.5 Tự dùng vật phẩm — job 30 phút/lượt

1. Chỉ xét người còn vật phẩm chưa dùng.
2. `freezableDate`: người đó lỡ **đúng một ngày** (hôm qua) và chuỗi > 0. Nghỉ từ hai ngày trở lên
   thì chuỗi đã đứt, không cứu.
3. Hôm qua thực ra có hoạt động (cache lạc hậu) → không dùng.
4. Transaction: gán `used_on_date` cho vật phẩm cũ nhất; `applyFrozenDay` nối mạch chuỗi **mà không
   cộng ngày**. Unique `(user_id, used_on_date)` chặn hai lượt quét bù cùng một ngày.

Là job chứ không phải nút bấm: hôm người dùng quên học cũng là hôm họ không mở app.

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `coin_transactions` | **Sổ cái xu** (dùng chung với Cửa hàng): `amount` (+ thu, − chi), `reason`, `dedupe_key` unique theo người |
| `streak_freezes` | Mỗi dòng một vật phẩm; `used_on_date` null = còn trong kho |
| `user_streaks` | Ghi khi tiêu vật phẩm (qua `applyFrozenDay`) |
| `activity_logs` | Đọc để chấm nhiệm vụ |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /rewards` | Số dư xu, trạng thái điểm danh, tiến độ ba nhiệm vụ, kho vật phẩm giữ chuỗi |
| `POST /rewards/check-in` | Điểm danh |
| `POST /rewards/missions/claim` | Nhận thưởng một nhiệm vụ (`missionId`) |
| `POST /rewards/streak-freeze/buy` | Mua vật phẩm giữ chuỗi |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/rewards/rewards.routes.ts` | Endpoint `/rewards/*`, `requireRole(USER)`; gọi thẳng service |
| `be/src/modules/rewards/rewards.service.ts` | `getRewardsSummary` (chạy song song: số dư, khoá đã nhận hôm nay, số hoạt động hôm nay, kho), `checkIn`, `claimMission`, `buyStreakFreeze` (khoá dòng), `consumeFreezeIfNeeded` (job gọi), `getCoinBalance` |
| `be/src/jobs/streak-freeze.job.ts` | Cron 30 phút: `runStreakFreezeTick` quét người còn vật phẩm, gọi `consumeFreezeIfNeeded` |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/rewards/components/DailyRewards.tsx` | `DailyRewardRows` (nút điểm danh + ba nhiệm vụ có thanh tiến độ và nút Nhận) và `StreakFreezeStrip` (kho vật phẩm, nút mua) — nhúng vào Tổng quan |
| `fe/src/features/rewards/rewards.api.ts` | Hàm gọi `/rewards/*` |
| `fe/src/features/rewards/rewards.hooks.ts` | `rewardsKeys`; `useRewards`, `useCheckIn`, `useClaimMission`, `useBuyStreakFreeze`. Ba mutation dùng chung `useRewardMutation`: ghi thẳng bản tổng hợp mới server trả về vào cache (`setQueryData`) và làm mới `statistics` |
| `fe/src/shared/components/AppLayout.tsx` | Số xu trên thanh trên cùng (`useRewards`) |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/rewards/rewards.ts` | `DAILY_CHECKIN_REWARD` (50), `STREAK_FREEZE_PRICE` (200), `MAX_STREAK_FREEZES` (3), `DAILY_MISSIONS`, `evaluateMissions` (chấm tiến độ từ số hoạt động), `missionDedupeKey`, `checkInDedupeKey` |
| `shared/src/streak/streak.ts` | `freezableDate`, `applyFrozenDay` |
| `shared/src/schemas/rewards.schema.ts` | `claimMissionSchema`; kiểu `RewardsSummary`, `CheckInState`, `StreakFreezeState`, `CoinChangeResult` |

## 8. Luồng lấy dữ liệu — nhận thưởng nhiệm vụ

1. `DailyRewardRows` → `useClaimMission().mutate(missionId)`.
2. `POST /rewards/missions/claim` → `rewards.service.claimMission`.
3. Service đếm `activity_logs` hôm nay theo loại → `evaluateMissions` → chưa đạt thì 400.
4. Ghi `coin_transactions(+20, dedupeKey = MISSION:<id>:<ngày>)`; trùng unique → 409.
5. Server trả bản tổng hợp mới; hook ghi thẳng vào cache `rewardsKeys.summary()` → số xu trên
   thanh trên cùng và nút Nhận đổi trạng thái ngay, không cần tải lại.

## 9. Liên quan

Xu chi ở [12](12-cua-hang-vi-kho.md). Ngày được bù tính vào chuỗi ở
[05](05-nhat-ky-hoat-dong-chuoi-ngay.md) và Báo cáo ở [06](06-tong-quan-thong-ke-bao-cao.md).
