# 4. Học, Ôn tập, Nối từ

> **Màn hình:** `/learn` (Học), `/review` (Ôn tập — tab Ôn tập và Lịch sử ôn), `/review/match`
> (trò chơi Nối từ) · **Module BE:** `study` · **Cờ tính năng:** cả nhánh `/study` chịu
> `VOCABULARY`; trong service kiểm thêm `LEARN` (Học) hoặc `FLASHCARDS` (Ôn tập, Cram, Nối từ) ·
> **Ai dùng:** người học · **Đặc tả sâu:** `docs/ke-hoach-hoc-on-flashcard.md`, `docs/logic-nghiep-vu/study.md`

## 1. Mục đích

Biến nội dung của Thư viện thành **hoạt động học có ghi nhận**: phát câu hỏi, chấm, cập nhật lịch
ôn theo thuật toán lặp lại ngắt quãng **SM-2**, ghi `activity_logs`. Đây là nguồn sinh hoạt động
học chính — mọi thay đổi ở đây lan ra chuỗi ngày, XP, mục tiêu, nhiệm vụ ngày và thống kê.

## 2. Nghiệp vụ và logic

### 2.1 Ba nguồn phiên — khác nhau ở chỗ có ghi hay không

| Nguồn | Màn | Ghi lịch ôn SM-2 | Ghi `card_reviews` | Ghi `activity_logs` | Cờ |
| --- | --- | --- | --- | --- | --- |
| `LEARN` — Học một bộ | `/learn` | Có | Có, kèm `session_key` | Có | `LEARN` |
| `REVIEW` — Ôn tập | `/review` | Có | Có | Có | `FLASHCARDS` |
| `CRAM` — Luyện nhanh | `/review` | **Không** | **Không** | **Không** | `FLASHCARDS` |
| Nối từ | `/review/match` | **Không** | **Không** | **Không** | `FLASHCARDS` |

Cram và Nối từ chỉ để luyện: ghi vào là cày được XP và chuỗi ngày vô hạn.

### 2.2 Hai cách làm một thẻ

| Chế độ | Cách chấm | Đầu vào SM-2 (quality) |
| --- | --- | --- |
| **Flashcard** — lật thẻ, tự đánh giá | Người học bấm Quên rồi / Khó nhớ / Nhớ được / Rất dễ. **Không phải chấm điểm**: `is_correct` của dòng Flashcard nghĩa là "nhớ" | `AGAIN → 0`, `HARD → 3`, `GOOD → 4`, `EASY → 5` |
| **Trắc nghiệm** — 4 phương án | Server chấm đúng/sai | Đúng → 4 (không phải 5 vì có 25% đoán mò), sai → 1 |

**Chỉ Trắc nghiệm được tính điểm.** Mọi số đúng/sai/độ chính xác chỉ lọc dòng
`mode = MULTIPLE_CHOICE`; màn kết quả phiên Flashcard chỉ hiện đã nhớ / chưa nhớ / tỉ lệ nhớ.

### 2.3 Nhóm thẻ

| Nhóm | Điều kiện |
| --- | --- |
| `NEW` — Mới | Chưa có `user_vocab_progress`. Không chọn bộ thì chỉ lấy trong các bộ **đã bắt đầu học** |
| `DUE` — Tới hạn | `next_review_date` = hôm nay |
| `OVERDUE` — Quá hạn | `next_review_date` < hôm nay |
| `WEAK` — Yếu | Quên ≥ 2 lần, hoặc đã làm ≥ 3 lần mà sai ≥ 40% |
| `ALL` — Cả bộ | Mọi thẻ đọc được |

- **Học** (`/learn`) luôn học **cả bộ** (`ALL`), xếp thẻ cần làm lên trước bằng `orderForLearning`:
  quá hạn → tới hạn → yếu → mới → còn lại.
- **Ôn tập** (`/review`) cho người học tự chọn nhóm, trên mọi bộ hoặc một bộ.
- Một phiên tối đa `limit` thẻ (mặc định 20, trần 50). Trắc nghiệm trên một bộ cần bộ ≥ 4 thẻ.

### 2.4 Phát đề — đáp án không rời server

Mỗi câu kèm **mã câu hỏi** mã hoá **AES-256-GCM** chứa `userId`, `cardId`, `source`, `mode`, và với
trắc nghiệm là vị trí đáp án đúng; hết hạn sau 24 giờ. Client không đọc, không sửa được mã. Chỉ ký
là **không đủ** vì base64 đọc được. Phương án nhiễu của trắc nghiệm lấy từ cùng bộ với thẻ, hướng
hỏi ngẫu nhiên (từ → nghĩa hoặc nghĩa → từ).

### 2.5 Chấm một câu — ghi ngay, không chờ hết phiên

1. Giải mã token, kiểm `userId` khớp, kiểm cờ theo `source`, **kiểm quyền đọc bộ lại** (bộ có thể vừa
   chuyển riêng tư hoặc bị chặn).
2. Cram → trả đúng/sai, dừng.
3. `attempt_key = SHA-256(token)`. `card_reviews.@@unique([userId, attemptKey])` chặn bấm hai lần —
   gửi trùng trả lại kết quả lần đầu.
4. Trong **một transaction**: ghi `card_reviews` → `reviewCard()` của SM-2 tính lịch ôn mới → cập
   nhật bộ đếm và `user_vocab_progress` → `recordActivity`: thẻ chưa từng học ghi `VOCAB_LEARNED`
   (8 XP), thẻ đã có lịch ghi `FLASHCARD_REVIEWED` (4 XP).

SM-2 (`shared/srs/sm2.ts`): sai (quality < 3) → học lại từ đầu, ôn sau 1 ngày; đúng → lần 1 cách 1
ngày, lần 2 cách 6 ngày, từ lần 3 nhân hệ số dễ (`ease_factor`, chặn dưới 1.3). Lịch tính theo
**ngày** (`next_review_date` kiểu DATE), không có mốc phút. Thẻ **đã thuộc** khi lặp ≥ 5 lần và
khoảng ôn ≥ 21 ngày.

### 2.6 Kết thúc phiên Học

Đếm số câu và số đúng **từ `card_reviews`** theo `session_key` (không tin client), rồi ghi một
`QUIZ_COMPLETED` (20 XP) với `dedupe_key = SESSION:<sessionKey>` — bấm kết thúc hai lần không thành
hai phiên. Đây là nguồn của mục tiêu "Số phiên học". Phiên chưa trả lời câu nào thì không ghi gì.

### 2.7 Nối từ

- Bàn 6 cặp (12 ô); dọn sạch thì sang bàn kế tiếp. Một lượt tối đa 60 cặp; bộ có < 4 cặp hợp lệ thì
  không chơi. Giới hạn giờ chọn trước: 60 / 90 / 120 / 180 giây.
- Nối đúng +10 điểm, mỗi cặp đúng liên tiếp +5, thưởng tối đa +20. Nối sai không trừ điểm, chỉ mất chuỗi.
- Tạm dừng bằng nút hoặc phím P; rời tab tự tạm dừng. Âm thanh tự sinh bằng Web Audio, mặc định tắt.
- **Không ghi gì cả**, nên là ngoại lệ của "đáp án không rời server": `GET /study/match` trả cả từ
  lẫn nghĩa và client tự chấm. Một lượt không có hai cặp trùng từ/nghĩa (`pickMatchPairs`), vì chấm theo id.

### 2.8 Số liệu của Ôn tập

| Endpoint | Nội dung |
| --- | --- |
| `GET /study/overview` | Số thẻ Mới / Tới hạn / Quá hạn / Yếu, ngày ôn gần nhất |
| `GET /study/due-count` | Tới hạn + quá hạn — huy hiệu "Ôn tập" trên sidebar |
| `GET /study/stats` | Học: số phiên, thẻ đã học, độ chính xác; Ôn tập: tổng lượt, đã thuộc, đang học |
| `GET /study/history` | Lịch sử từng lần làm (phân trang); thẻ của bộ đã mất quyền tự biến khỏi lịch sử |
| `GET /study/insights` | Cho trang Tổng quan: vốn từ theo trạng thái nhớ (`memoryStateOf`), lịch ôn 7 ngày tới, độ chính xác trắc nghiệm |

`card_reviews` **chỉ** phục vụ lịch sử và độ chính xác. Chuỗi ngày, XP, thống kê ngày vẫn đọc
`activity_logs`.

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `user_vocab_progress` | **Một thẻ, một trạng thái nhớ** dù làm ở Học hay Ôn tập: `repetitions`, `interval_days`, `ease_factor`, `next_review_date`, `lapses`, `correct_count`, `wrong_count` |
| `card_reviews` | Lịch sử từng lần làm: chế độ, đúng/nhớ, quality, khoảng ôn trước/sau, thời gian trả lời, `attempt_key`, `session_key` |
| `activity_logs` | Ghi `VOCAB_LEARNED`, `FLASHCARD_REVIEWED`, `QUIZ_COMPLETED` (qua `recordActivity`) |
| `topics`, `vocabularies` | Đọc thẻ, luôn qua `readableSetWhere` |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `POST /study/questions` | Phát đề theo nguồn, chế độ, nhóm, bộ, số lượng |
| `POST /study/answers` | Nộp một câu: `{token, rating}` (Flashcard) hoặc `{token, choiceIndex}` (Trắc nghiệm), kèm `responseMs`, `sessionKey` |
| `POST /study/sessions/finish` | Kết thúc phiên Học |
| `GET /study/overview`, `/study/due-count`, `/study/stats`, `/study/insights`, `/study/history` | Số liệu (mục 2.8) |
| `GET /study/match?setId=` | Bộ cặp cho Nối từ |

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/study/study.routes.ts` | Endpoint `/study/*`, `requireRole(USER)`, validate Zod |
| `be/src/modules/study/study.controller.ts` | `questions`, `answer`, `finish`, `overview`, `dueCount`, `stats`, `insights`, `history`, `matchDeck` |
| `be/src/modules/study/study.service.ts` | Toàn bộ nghiệp vụ: kiểm cờ theo nguồn, chọn thẻ theo nhóm, `orderForLearning`, dựng trắc nghiệm, chấm, transaction SM-2 + `card_reviews` + `recordActivity`, kết thúc phiên, số liệu, `countDueCards` (cron dùng), `summarizeProgress` (Thư viện dùng), `getMatchDeck` |
| `be/src/modules/study/question-token.ts` | Mã hoá/giải mã mã câu hỏi AES-256-GCM, `attemptKeyOf` (SHA-256 của token) |
| `be/src/modules/library/library.access.ts` | Quyền đọc bộ thẻ cho mọi truy vấn ở trên |
| `be/src/modules/activity-logs/activity-log.service.ts` | `recordActivity` — ghi hoạt động, cập nhật chuỗi ngày |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/study/components/LearnPage.tsx` | Màn Học: chọn bộ (hoặc nhận `?set=` từ trang chi tiết), chọn chế độ, chạy `StudySession` với nguồn `LEARN`, nhóm `ALL` |
| `fe/src/features/study/components/ReviewPage.tsx` | Màn Ôn tập: tab **Ôn tập** (số thẻ từng nhóm, chọn nhóm/chế độ/Cram, thống kê, lối vào Nối từ) và tab **Lịch sử ôn** |
| `fe/src/features/study/components/SessionSetup.tsx` | Bảng chọn trước khi bắt đầu: chế độ Flashcard/Trắc nghiệm, nhóm thẻ (Ôn tập), số thẻ; `GroupCounts` hiện số thẻ mỗi nhóm |
| `fe/src/features/study/components/StudySession.tsx` | Chạy một phiên: tải đề, lật thẻ + bốn nút tự đánh giá hoặc bốn phương án trắc nghiệm, gửi từng câu, màn kết quả (Flashcard: đã nhớ/chưa nhớ; Trắc nghiệm: điểm), gọi kết thúc phiên |
| `fe/src/features/study/components/MatchGamePage.tsx` | Màn Nối từ: chọn bộ và thời gian, tải bộ cặp |
| `fe/src/features/study/components/MatchGame.tsx` | Bàn chơi: chọn ô, chấm tại chỗ, combo điểm, đồng hồ, tạm dừng, chuyển bàn, màn tổng kết |
| `fe/src/features/study/match-game.sound.ts` | Âm thanh tự sinh bằng Web Audio API |
| `fe/src/features/study/study.api.ts` | Hàm gọi `/study/*` |
| `fe/src/features/study/study.hooks.ts` | `studyKeys`; `useStudyOverview`, `useDueCount`, `useStudyStats`, `useStudyInsights`, `useReviewHistory`, `useLoadQuestions`, `useSubmitAnswer`, `useFinishSession`, `useLoadMatchDeck`; `useRefreshAfterSession` làm mới `study`, `library`, `statistics` sau phiên |
| `fe/src/shared/components/Sidebar.tsx` | Huy hiệu số thẻ cần ôn trên mục Ôn tập (`useDueCount`) |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/srs/sm2.ts` | Thuật toán SM-2: `initialSrsState`, `reviewCard`, `isDue` — **chỗ duy nhất** tính giãn cách |
| `shared/src/study/study.ts` | `StudyMode`, `StudyGroup`, `StudySource`, `ReviewRating`, `RATING_QUALITY`, `qualityForMultipleChoice`, `applyAnswerCounters`, ngưỡng thẻ Yếu (`isWeakCard`), đã thuộc (`isMastered`), `dueStatusOf`, `memoryStateOf`, `orderForLearning`, `accuracyPercent`, giới hạn phiên |
| `shared/src/study/multiple-choice.ts` | `buildMultipleChoice` (4 phương án, nhiễu cùng bộ), `pickDirection`, `shuffle`, `normalizeChoiceText` |
| `shared/src/study/match-game.ts` | Luật Nối từ: số cặp mỗi bàn, thời lượng, `matchPoints`, `pickMatchPairs`, `splitMatchBoards`, `buildMatchBoard`, `isMatchingPair` |
| `shared/src/schemas/study.schema.ts` | Schema phát đề, nộp câu, kết thúc phiên, lịch sử, Nối từ; kiểu `StudyQuestion`, `AnswerResult`, `StudyOverview`, `StudyInsights`… |

## 8. Luồng lấy dữ liệu

### 8.1 Một câu trắc nghiệm

```mermaid
sequenceDiagram
    autonumber
    participant UI as StudySession
    participant BE as study.service
    participant DB as MySQL
    UI->>BE: POST /study/questions {source, mode, setId, limit}
    BE->>DB: Thẻ đọc được (readableSetWhere) + tiến độ
    BE-->>UI: Câu hỏi + 4 phương án + token mã hoá (không có đáp án)
    UI->>BE: POST /study/answers {token, choiceIndex, responseMs, sessionKey}
    BE->>BE: Giải mã token, kiểm userId, cờ, quyền
    BE->>DB: Transaction: card_reviews → SM-2 → user_vocab_progress → activity_logs (+ user_streaks)
    BE-->>UI: Đúng/sai + đáp án + ngày ôn tiếp
    UI->>BE: POST /study/sessions/finish {sessionKey} (cuối phiên Học)
    BE->>DB: Đếm card_reviews theo session_key, ghi QUIZ_COMPLETED
```

Sau phiên, `useRefreshAfterSession` làm mới cache `study`, `library`, `statistics` → huy hiệu
sidebar, tiến độ bộ thẻ và chuỗi ngày trên thanh trên cùng tự cập nhật.

### 8.2 Nối từ

1. `MatchGamePage` → `useLoadMatchDeck` → `GET /study/match?setId=`.
2. `study.service.getMatchDeck`: `findReadableSet`, lấy thẻ, `pickMatchPairs` bỏ cặp trùng.
3. `MatchGame` chia bàn (`splitMatchBoards`), chấm tại chỗ bằng `isMatchingPair`. Không gọi API nào nữa.

## 9. Liên quan

- Mỗi câu trả lời (trừ Cram) → chuỗi ngày, XP, cấp độ, hạng, nhiệm vụ ngày, tiến độ mục tiêu,
  thói quen tự động, và tắt nhắc nhở hôm đó → [05](05-nhat-ky-hoat-dong-chuoi-ngay.md),
  [06](06-tong-quan-thong-ke-bao-cao.md), [07](07-muc-tieu.md), [08](08-thoi-quen.md), [11](11-phan-thuong.md).
- Cron nhắc nhở dùng `countDueCards` để viết "Bạn có N thẻ cần ôn" → [18](18-thong-bao-nhac-nho.md).
