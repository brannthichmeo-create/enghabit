# Tài liệu hệ thống ENG//HABIT

> Tài liệu mô tả hệ thống theo **tính năng**: hệ thống làm gì, có những tính năng nào, nghiệp vụ và
> logic của từng tính năng, và **mỗi tính năng nằm ở những file nào** ở frontend (`fe`), backend
> (`be`) và gói dùng chung (`shared`), dữ liệu đi từ màn hình xuống database ra sao.
>
> **Nguồn:** rà soát mã nguồn ngày 10/12/2026 (commit `bf28823`). Khi code đổi mà tài liệu chưa đổi,
> **code là đúng**.
>
> Tài liệu chuyên sâu hơn cho từng phần (đọc khi sửa code): `docs/logic-nghiep-vu/` (logic từng
> module BE), `docs/ke-hoach-*.md` (đặc tả từng tính năng lớn), `docs/phu-luc-erd.md`,
> `docs/color-rules.md`, `CLAUDE.md` (quy tắc bắt buộc khi viết code).

## Mục lục

1. [Hệ thống làm gì?](#1-hệ-thống-làm-gì)
2. [Kiến trúc và cách dữ liệu chạy](#2-kiến-trúc-và-cách-dữ-liệu-chạy)
3. [Danh mục tính năng](#3-danh-mục-tính-năng)
4. [Thành phần dùng chung](#4-thành-phần-dùng-chung) — file không thuộc riêng tính năng nào
5. Chi tiết từng tính năng — mỗi tệp một tính năng, liệt kê ở mục 3

---

## 1. Hệ thống làm gì?

### 1.1 Vấn đề

Người học tiếng Anh thường **không thiếu tài liệu, mà thiếu cơ chế giữ thói quen học đều đặn**.
Học dồn vài hôm rồi bỏ cả tuần là kiểu thất bại phổ biến nhất.

### 1.2 Cách hệ thống giải quyết

ENG//HABIT (English Learning Habit Building Application) là ứng dụng web giúp người học **xây và
giữ thói quen học tiếng Anh**. Nó gộp ba mảng vào một chỗ:

| Mảng | Người học làm gì | Tính năng |
| --- | --- | --- |
| **Học** | Học từ vựng bằng flashcard và trắc nghiệm; ôn lại đúng lúc sắp quên theo thuật toán lặp lại ngắt quãng SM-2 | Thư viện bộ thẻ, Học, Ôn tập, Nối từ |
| **Duy trì thói quen** | Đặt mục tiêu, lập thói quen lặp lại, ghi việc trong ngày, được nhắc đúng giờ | Mục tiêu, Thói quen, Việc cần làm, Lịch, Thông báo & nhắc nhở |
| **Theo dõi và động viên** | Thấy chuỗi ngày học liên tiếp, XP, cấp độ, biểu đồ, báo cáo; nhận xu, mua vật phẩm; so hạng với bạn bè; học cùng nhóm | Tổng quan & Báo cáo, Phần thưởng, Cửa hàng, Bảng xếp hạng, Bạn bè, Trò chuyện, Cộng đồng, Nhóm lớp, Trợ lý AI |

Bên cạnh người học là **quản trị viên**: người vận hành hệ thống (quản lý tài khoản, soạn bộ thẻ
"Hệ thống", kiểm duyệt nội dung, duyệt yêu cầu cấp lại mật khẩu, bật/tắt tính năng, quản lý cửa
hàng). Quản trị viên **không phải người học**: không có chuỗi ngày, XP, xu hay nhắc nhở học.

### 1.3 Tác nhân

| Tác nhân | Vào hệ thống bằng | Thấy gì |
| --- | --- | --- |
| Khách | `/login`, `/register`, `/forgot-password` | Chỉ ba màn đăng nhập, đăng ký, quên mật khẩu |
| Người học (`USER`) | Đăng nhập → `/` (Tổng quan) | Toàn bộ khu học tập, thống kê, xã hội |
| Quản trị viên (`ADMIN`) | Đăng nhập → `/admin` | Khu quản trị, cộng thêm Cộng đồng (để kiểm duyệt), Thông báo, Trang cá nhân |
| Tiến trình nền (cron) | Chạy trong backend | Gửi nhắc nhở học (15 phút/lượt), tự dùng vật phẩm giữ chuỗi (30 phút/lượt) |

### 1.4 Nguyên tắc cốt lõi của cả hệ thống

Năm nguyên tắc dưới đây chi phối gần như mọi tính năng. Hiểu chúng trước thì đọc phần chi tiết
sẽ dễ hơn.

1. **`activity_logs` là nguồn sự thật duy nhất của việc học.** Mỗi hành động học (học thẻ mới, ôn
   thẻ, kết thúc phiên Học, check-in thói quen) ghi một dòng. Chuỗi ngày, XP, cấp độ, thống kê,
   bảng xếp hạng, tiến độ mục tiêu, nhiệm vụ ngày, quyết định có nhắc hay không — tất cả **tính
   lại từ bảng này** mỗi lần đọc. Không có bảng tổng hợp nào khác.
2. **Một ngày học là ngày theo múi giờ của người học.** Mỗi dòng hoạt động lưu thêm cột
   `local_date` (tính một lần ở backend lúc ghi, theo `users.timezone`). Mọi phép tính ngày, tuần,
   tháng đều gom theo cột này.
3. **Những thứ không phải học thì không ghi `activity_logs`**: điểm danh nhận xu, mua vật phẩm,
   việc cần làm, lịch cá nhân, nhắn tin, hỏi trợ lý AI, chơi Nối từ, luyện Cram. Ghi vào là bấm
   một nút đủ giữ chuỗi và mọi thống kê học tập sẽ sai.
4. **Quyền kiểm ở backend, ngay trong câu truy vấn.** Ẩn nút trên giao diện là chưa đủ. Không có
   quyền đọc một đối tượng thì nhận **404**, không phải 403 — với người đó, đối tượng không tồn tại.
5. **Tính năng bật/tắt được.** Quản trị viên tắt một tính năng thì mục biến khỏi sidebar, URL ra
   trang 404, API trả 404; bật lại thì mọi dữ liệu còn nguyên.

---

## 2. Kiến trúc và cách dữ liệu chạy

### 2.1 Công nghệ

| Lớp | Công nghệ |
| --- | --- |
| Frontend web (`fe/`) | React + Vite + TypeScript, TailwindCSS, React Router, TanStack Query (cache dữ liệu server), Zustand (state cục bộ), axios, socket.io-client |
| Backend (`be/`) | Node.js + Express + TypeScript, Zod (kiểm dữ liệu vào), pino (log), Socket.IO (thời gian thực), node-cron (tiến trình nền) |
| Database | MySQL (MariaDB của XAMPP, chạy local), truy cập **chỉ qua Prisma** |
| Dùng chung (`shared/`) | Gói `@enghabit/shared`: schema Zod, enum, thuật toán SM-2, tính chuỗi ngày, XP/cấp độ, quy tắc nghiệp vụ dùng ở cả FE lẫn BE |
| Xác thực | JWT tự triển khai: access token 15 phút (header `Authorization`) + refresh token 30 ngày (cookie `httpOnly`) |
| Push | OneSignal — chỉ là kênh gửi; lịch gửi do cron của backend quyết định |
| Mobile (`mobile/`) | Dự kiến React Native, **chưa làm** |

### 2.2 Cấu trúc thư mục

```text
enghabit/
├── fe/src/
│   ├── main.tsx                 # Điểm vào: QueryClient, Router, ThemeProvider, ngôn ngữ
│   ├── routes/AppRoutes.tsx     # Toàn bộ route + guard (Learner / Admin / Gated / Feature)
│   ├── features/<tính năng>/    # Mỗi tính năng một thư mục
│   │   ├── <tên>.api.ts         #   Hàm gọi API (axios)
│   │   ├── <tên>.hooks.ts       #   Hook TanStack Query: khoá cache, useQuery, useMutation
│   │   └── components/          #   Màn hình và thành phần giao diện
│   └── shared/                  # Khung app, component chung, i18n, theme, api-client
├── be/src/
│   ├── server.ts, app.ts        # Khởi động server, gắn router + guard
│   ├── modules/<tính năng>/     # routes → controller → service → Prisma
│   ├── jobs/                    # Cron nhắc nhở, cron vật phẩm giữ chuỗi, client OneSignal
│   ├── lib/                     # prisma (singleton), logger, realtime (Socket.IO)
│   └── common/                  # Middleware (xác thực, validate, lỗi), lớp lỗi, tiện ích ngày
├── be/prisma/                   # schema.prisma, migrations, seed, script tính lại streak
├── be/knowledge/                # Kho tri thức đã duyệt của Trợ lý AI
└── shared/src/                  # Gói @enghabit/shared (build ra dist/ bằng tsup)
```

Tên tính năng **giống hệt nhau giữa `fe/src/features` và `be/src/modules`** (`goals` ở FE là
`goals` ở BE).

### 2.3 Đường đi của một request — áp dụng cho mọi tính năng

```mermaid
sequenceDiagram
    autonumber
    participant C as Component (màn hình)
    participant H as Hook (*.hooks.ts)<br/>TanStack Query
    participant A as *.api.ts + apiClient (axios)
    participant G as app.ts<br/>requireAuth → requireFeature
    participant R as *.routes.ts<br/>requireRole + validate (Zod)
    participant K as *.controller.ts
    participant S as *.service.ts
    participant P as Prisma → MySQL

    C->>H: useXxx() khi render
    H->>H: Có cache còn mới (≤ 30 giây)? Trả luôn
    H->>A: queryFn gọi hàm API
    A->>G: HTTP /api/v1/... + Bearer token
    G->>R: Đúng người, tính năng đang bật
    R->>K: Đúng vai trò, dữ liệu vào hợp lệ
    K->>S: Gọi service với userId từ token
    S->>P: Truy vấn có điều kiện quyền
    P-->>S: Bản ghi
    S-->>K: DTO (đối tượng trả về)
    K-->>A: JSON
    A-->>H: Dữ liệu
    H-->>C: data / isLoading / error
```

Giải thích từng lớp:

| Lớp | Vai trò | Ví dụ |
| --- | --- | --- |
| **Component** | Vẽ giao diện, gọi hook, không tự gọi HTTP | `HabitsPage.tsx` gọi `useHabits()` |
| **Hook** | Khai báo **khoá cache** (`habitKeys`), `useQuery` để đọc, `useMutation` để ghi; ghi xong thì **làm mới** (`invalidateQueries`) các khoá liên quan để màn hình tự cập nhật | `useCheckInHabit` làm mới `habitKeys` và `statisticsKeys` |
| **`*.api.ts`** | Một hàm cho mỗi endpoint, gọi `apiClient` | `checkIn(id, body)` → `POST /habits/:id/check-in` |
| **`apiClient`** (`fe/src/shared/lib/api-client.ts`) | Gắn access token; gặp 401 thì **gom mọi request lỗi vào một lần refresh** rồi thử lại | |
| **`app.ts`** | Gắn router theo tiền tố, cùng `requireAuth` và `requireFeature(cờ)` | `/habits` chịu cờ `HABITS` |
| **`*.routes.ts`** | Khai báo endpoint, `requireRole`, `validateBody/Query/Params` bằng schema Zod của `shared` | |
| **`*.controller.ts`** | Đọc `req`, lấy `req.user` (id, vai trò, múi giờ), gọi service, trả JSON. Không có nghiệp vụ | Một số module nhỏ gộp controller vào routes |
| **`*.service.ts`** | **Toàn bộ nghiệp vụ**: kiểm quyền, tính toán, transaction, ghi `activity_logs` qua `recordActivity` | |
| **Prisma** | Một instance duy nhất (`be/src/lib/prisma.ts`) | |

Lỗi đi ngược lại: service ném `AppError` (`NotFoundError`, `ConflictError`…) →
`error-handler.ts` đổi thành JSON `{ message }` với mã HTTP tương ứng → FE đọc bằng
`getErrorMessage()` và hiện bằng `useToast()`.

### 2.4 Thời gian thực (chỉ dùng cho Trò chuyện)

Socket.IO gắn cùng cổng với API (`be/src/lib/realtime.ts`). **Socket chỉ để đẩy, không để ghi**:
gửi tin vẫn đi qua REST, ghi DB xong backend mới đẩy sự kiện tới phòng `user:<id>`. FE mở **một**
kết nối cho cả tab (`fe/src/shared/lib/realtime.ts`), nối trong `ChatRealtime` gắn ở `AppLayout`,
và sự kiện sửa thẳng vào cache TanStack Query.

### 2.5 Tiến trình nền

| Job | Chu kỳ | Việc |
| --- | --- | --- |
| `be/src/jobs/reminder.job.ts` | 15 phút | Nhắc học theo mốc giờ người học đặt, cảnh báo chuỗi sắp đứt (21:30), nhắc theo giờ của từng thói quen |
| `be/src/jobs/streak-freeze.job.ts` | 30 phút | Tự dùng vật phẩm giữ chuỗi cho người lỡ nghỉ đúng một ngày |

Lúc khởi động, `server.ts` còn chạy nền (không chờ, lỗi chỉ ghi log): đồng bộ kho tri thức của
Trợ lý AI và nạp danh mục cửa hàng còn thiếu.

### 2.6 Vai trò và guard ở giao diện

`fe/src/routes/AppRoutes.tsx` bọc mỗi route bằng một guard:

| Guard | Ý nghĩa |
| --- | --- |
| `PublicOnly` | Chỉ khi chưa đăng nhập (đăng nhập rồi thì đẩy về trang chủ) |
| `RequireAuth` | Phải đăng nhập; bọc cả khung `AppLayout` |
| `Learner` | Chỉ người học; quản trị viên bị đẩy về `/admin` |
| `Gated flag=…` | Người học + tính năng đang bật; chưa biết trạng thái cờ thì chưa vẽ; tắt thì ra 404 |
| `Admin` | Chỉ quản trị viên |
| `Feature` | Mọi người đã đăng nhập (trang cá nhân, thông báo) |

Mỗi guard nhận `name` = tên màn hình, dùng cho Error Boundary riêng của từng màn.

---

## 3. Danh mục tính năng

| # | Tính năng | Ai dùng | Màn hình | Module BE | Cờ tính năng | Tệp chi tiết |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Tài khoản và xác thực | Khách, mọi vai trò | `/login`, `/register`, `/forgot-password` | `auth` | — | [01-tai-khoan-xac-thuc.md](01-tai-khoan-xac-thuc.md) |
| 2 | Trang cá nhân và giao diện | Mọi vai trò | `/profile` | `auth` | — | [02-trang-ca-nhan-giao-dien.md](02-trang-ca-nhan-giao-dien.md) |
| 3 | Thư viện bộ thẻ | Người học; admin soạn bộ Hệ thống | `/library`, `/library/:id` | `library`, `topics` | `VOCABULARY` | [03-thu-vien-bo-the.md](03-thu-vien-bo-the.md) |
| 4 | Học, Ôn tập, Nối từ | Người học | `/learn`, `/review`, `/review/match` | `study` | `LEARN`, `FLASHCARDS` | [04-hoc-on-tap-noi-tu.md](04-hoc-on-tap-noi-tu.md) |
| 5 | Nhật ký hoạt động và chuỗi ngày | (nội bộ) | — | `activity-logs` | — | [05-nhat-ky-hoat-dong-chuoi-ngay.md](05-nhat-ky-hoat-dong-chuoi-ngay.md) |
| 6 | Tổng quan, thống kê, Báo cáo | Người học | `/`, `/report` | `statistics` | `REPORT` (riêng Báo cáo) | [06-tong-quan-thong-ke-bao-cao.md](06-tong-quan-thong-ke-bao-cao.md) |
| 7 | Mục tiêu | Người học | `/goals` | `goals` | `GOALS` | [07-muc-tieu.md](07-muc-tieu.md) |
| 8 | Thói quen | Người học | `/habits` | `habits` | `HABITS` | [08-thoi-quen.md](08-thoi-quen.md) |
| 9 | Việc cần làm | Người học | `/todos` | `todos` | `TODO` | [09-viec-can-lam.md](09-viec-can-lam.md) |
| 10 | Lịch cá nhân | Người học | `/calendar` | `calendar` | `CALENDAR` | [10-lich-ca-nhan.md](10-lich-ca-nhan.md) |
| 11 | Phần thưởng (điểm danh, nhiệm vụ, giữ chuỗi) | Người học, cron | Trong `/` | `rewards` | `REWARDS` | [11-phan-thuong.md](11-phan-thuong.md) |
| 12 | Cửa hàng, Ví, Kho vật phẩm | Người học; admin soạn danh mục | `/shop`, `/wallet`, `/inventory` | `shop` | `SHOP` | [12-cua-hang-vi-kho.md](12-cua-hang-vi-kho.md) |
| 13 | Bảng xếp hạng | Người học | `/leaderboard` | `leaderboard` | `LEADERBOARD` | [13-bang-xep-hang.md](13-bang-xep-hang.md) |
| 14 | Bạn bè | Người học | `/friends` | `friends` | `FRIENDS` | [14-ban-be.md](14-ban-be.md) |
| 15 | Trò chuyện | Người học | `/chat`, `/chat/:userId` | `chat` | `CHAT` | [15-tro-chuyen.md](15-tro-chuyen.md) |
| 16 | Cộng đồng | Người học, admin kiểm duyệt | `/community` | `community` | `COMMUNITY` | [16-cong-dong.md](16-cong-dong.md) |
| 17 | Nhóm lớp | Người học | `/groups`, `/groups/:id` | `groups` | `GROUPS` | [17-nhom-lop.md](17-nhom-lop.md) |
| 18 | Thông báo và nhắc nhở | Mọi vai trò, cron | Chuông, `/notifications` | `notifications`, `jobs` | — | [18-thong-bao-nhac-nho.md](18-thong-bao-nhac-nho.md) |
| 19 | Trợ lý AI | Người học | `/assistant`, khung chat nổi | `ai` | `AI_ASSISTANT` | [19-tro-ly-ai.md](19-tro-ly-ai.md) |
| 20 | Quản lý tính năng | Quản trị viên | `/admin/features` | `feature-flags` | — | [20-quan-ly-tinh-nang.md](20-quan-ly-tinh-nang.md) |
| 21 | Quản trị hệ thống | Quản trị viên | `/admin/*` | `admin` | — | [21-quan-tri-he-thong.md](21-quan-tri-he-thong.md) |

**Đang tạm ẩn khỏi giao diện** (route và API vẫn chạy, gõ thẳng URL vẫn vào được): mục Việc cần
làm, Trợ lý AI, Lịch trên sidebar người học; nút Việc cần làm trên thanh trên cùng; khung chat nổi
của Trợ lý AI; mục Quản lý tính năng trên sidebar quản trị. Các chỗ ẩn đánh dấu `TẠM ẨN` trong
`Sidebar.tsx` và `AppLayout.tsx`.

### 3.1 Mỗi tệp chi tiết có cùng khung

1. **Mục đích** — tính năng giải quyết việc gì.
2. **Nghiệp vụ và logic** — quy tắc, các bước xử lý, con số.
3. **Dữ liệu** — bảng database tính năng ghi và đọc.
4. **API** — endpoint backend.
5. **File backend** — từng file và tác dụng.
6. **File frontend** — từng file và tác dụng.
7. **File dùng chung (`shared`)**.
8. **Luồng lấy dữ liệu** — từ màn hình tới database và ngược lại, cho các thao tác chính.
9. **Liên quan** — tính năng khác chịu ảnh hưởng.

### 3.2 Bản đồ liên kết giữa các tính năng

```mermaid
flowchart LR
    subgraph HOC["Học"]
        LIB["Thư viện"]
        STUDY["Học / Ôn tập"]
        HAB["Thói quen<br/>(tự tích)"]
    end
    AL[("activity_logs<br/>nguồn sự thật")]
    subgraph DO["Đo lường — chỉ ĐỌC activity_logs"]
        STAT["Tổng quan / Báo cáo<br/>XP, cấp độ, chuỗi"]
        GOAL["Mục tiêu"]
        LB["Bảng xếp hạng"]
        MIS["Nhiệm vụ ngày"]
        CRON["Cron nhắc nhở"]
    end
    subgraph XU["Xu — sổ cái riêng coin_transactions"]
        REW["Phần thưởng"]
        SHOP["Cửa hàng"]
    end

    LIB --> STUDY
    STUDY -->|recordActivity| AL
    HAB -->|recordActivity| AL
    AL --> STAT
    AL --> GOAL
    AL --> LB
    AL --> MIS
    AL --> CRON
    MIS --> REW
    REW -->|thu xu| SHOP
    GOAL -.->|habits.goal_id| HAB
```

---

## 4. Thành phần dùng chung

Các file dưới đây không thuộc riêng tính năng nào nhưng mọi tính năng đều đi qua.

### 4.1 Backend

| File | Tác dụng |
| --- | --- |
| `be/src/server.ts` | Điểm vào: kiểm kết nối DB, cấp mã công khai còn thiếu cho người dùng (`ensurePublicIds`), mở cổng, gắn Socket.IO, đồng bộ kho tri thức AI, nạp danh mục cửa hàng, bật hai cron, tắt êm khi nhận SIGTERM/SIGINT |
| `be/src/app.ts` | Tạo ứng dụng Express: helmet, CORS, giới hạn kích thước body (5 MB cho cộng đồng/chat, 3 MB cho nhập thẻ, 1 MB còn lại), cookie, log có request-id, `/health`, gắn mọi router dưới `/api/v1` cùng `requireAuth` + `requireFeature` |
| `be/src/config/env.ts` | Đọc và kiểm biến môi trường (`DATABASE_URL`, khoá JWT, `CORS_ORIGIN`, cấu hình LLM, OneSignal…) bằng Zod |
| `be/src/lib/prisma.ts` | **Prisma Client duy nhất** (có chống tạo lại khi hot-reload), `assertDatabaseConnection`, `disconnectPrisma` |
| `be/src/lib/logger.ts` | Logger pino: `logger` cho request, `jobLogger` riêng cho cron |
| `be/src/lib/realtime.ts` | Socket.IO: xác thực lúc bắt tay, phòng theo người dùng, `emitToUser`, `isOnline`, `disconnectUser`, theo dõi trực tuyến |
| `be/src/common/middlewares/auth-guard.ts` | `requireAuth` (kiểm JWT, gắn `req.user = {id, role, timezone}`), `requireRole`, `currentUser` |
| `be/src/common/middlewares/validate.ts` | `validateBody/Query/Params` bằng schema Zod; `getValidatedQuery/Params` để đọc kết quả đã ép kiểu |
| `be/src/common/middlewares/async-handler.ts` | Bọc handler async để lỗi rơi vào error middleware |
| `be/src/common/middlewares/error-handler.ts` | `notFoundHandler` (404 cho route lạ) và `errorHandler` (đổi `AppError`, lỗi Zod, lỗi Prisma thành JSON) |
| `be/src/common/errors/app-error.ts` | Lớp lỗi theo mã HTTP: `BadRequestError` 400, `UnauthorizedError` 401, `ForbiddenError` 403, `NotFoundError` 404, `ConflictError` 409, `TooManyRequestsError` 429, `ServiceUnavailableError` 503 |
| `be/src/common/utils/db-date.ts` | Đổi qua lại giữa chuỗi `YYYY-MM-DD` và cột `DATE` của MySQL |
| `be/src/common/utils/prisma-error.ts` | `isUniqueViolation` — nhận lỗi trùng khoá unique (P2002) để đổi thành 409 |
| `be/prisma/schema.prisma` | Toàn bộ 53 bảng; model `PascalCase` số ít `@@map` sang bảng `snake_case` số nhiều |
| `be/prisma/seed.ts`, `seed-chat.ts`, `seed-data/` | Dữ liệu mẫu idempotent (admin, người học mẫu, bộ thẻ, bạn bè và tin nhắn mẫu) |
| `be/prisma/scripts/recompute-streak.ts` | Tính lại chuỗi ngày từ `activity_logs` + `streak_freezes` |

### 4.2 Frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/main.tsx` | Tạo `QueryClient` (dữ liệu coi là mới trong 30 giây), bọc lần lượt `QueryClientProvider` → `LanguageProvider` → `ThemeProvider` → `ToastProvider` → `BrowserRouter` → `ConfirmProvider` → `AppRoutes` |
| `fe/src/routes/AppRoutes.tsx` | Khai báo mọi route và guard (mục 2.6) |
| `fe/src/shared/components/AppLayout.tsx` | Khung app sau đăng nhập: sidebar, thanh trên cùng (chuỗi ngày, cấp độ, xu, chuông thông báo, đổi ngôn ngữ, sáng/tối), breadcrumb, nối socket chat (`ChatRealtime`), cảnh nền động |
| `fe/src/shared/components/Sidebar.tsx` | Menu theo vai trò, ẩn mục theo cờ tính năng, huy hiệu (thẻ cần ôn, thông báo chưa đọc, tin nhắn chưa đọc); chứa `Avatar` — chỗ **duy nhất** vẽ khung viền ảnh đại diện |
| `fe/src/shared/components/Breadcrumb.tsx` + `shared/lib/breadcrumbs.ts` | Breadcrumb theo bản đồ `TRAILS`; `useBreadcrumbTail` cho màn phụ |
| `fe/src/shared/components/ui.tsx` | Bộ component cơ bản: `Button`, `Card`, `PageHeader`, `SectionTitle`, `Field`, `Input`, `PasswordInput`, `Textarea`, `Badge`, `ProgressBar`, `Switch`, `Skeleton`, `ErrorState`, `EmptyState` |
| `fe/src/shared/components/Select.tsx` | Ô chọn tự dựng theo theme (thay `<select>` gốc) |
| `fe/src/shared/components/Modal.tsx`, `ConfirmDialog.tsx`, `Toast.tsx`, `Tooltip.tsx` | Hộp thoại, xác nhận (`useConfirm`), thông báo nổi (`useToast`), chú thích |
| `fe/src/shared/components/ActivityChart.tsx`, `ActivityCalendar.tsx`, `ProgressRing.tsx`, `StatusRow.tsx` | Biểu đồ hoạt động, lịch hoạt động kiểu ô màu, vòng tiến độ, dòng trạng thái |
| `fe/src/shared/components/ChibiMascot.tsx`, `Celebration.tsx`, `AmbientScene.tsx` | Linh vật bảy biểu cảm của app, hiệu ứng ăn mừng, cảnh nền động của theme Quán cà phê |
| `fe/src/shared/components/Logo.tsx`, `Wordmark.tsx` | Logo mèo và chữ ENG//HABIT dạng ảnh |
| `fe/src/shared/components/FeatureErrorBoundary.tsx`, `NotFoundPage.tsx` | Bắt lỗi cục bộ từng màn, trang 404 |
| `fe/src/shared/lib/api-client.ts` | axios dùng chung: gắn token, tự refresh khi 401, `getErrorMessage` |
| `fe/src/shared/lib/config.ts` | `API_BASE_URL`, `REALTIME_URL`, `apiUrl` (ghép đường dẫn ảnh dưới gốc API) |
| `fe/src/shared/lib/authed-image.ts` | `useAuthedImageSrc` — tải ảnh cần token thành Blob → object URL (ảnh bìa, tệp chat, tệp nhóm) |
| `fe/src/shared/lib/realtime.ts` | Một kết nối Socket.IO cho cả tab |
| `fe/src/shared/lib/labels.ts` | Nhãn hiển thị: `goalName`, loại thói quen, loại hoạt động, mức hiệu quả, thứ trong tuần |
| `fe/src/shared/lib/date-time.ts`, `focus-trap.ts` | Định dạng giờ theo ngôn ngữ; giữ focus trong hộp thoại, khoá cuộn nền |
| `fe/src/shared/i18n/language.tsx`, `en.ts` | `t()` — khoá dịch là câu tiếng Việt; bản tiếng Anh |
| `fe/src/shared/theme/ThemeProvider.tsx`, `themes.ts` | Hai theme (Neo Brutal, Chibi Pastel), chế độ sáng/tối, gắn `data-theme`/`data-palette`/`data-skin` lên `<html>` |
| `fe/src/index.css` | Token màu, font, bo góc, bóng của mọi theme |

### 4.3 Gói `shared`

| File | Tác dụng |
| --- | --- |
| `shared/src/index.ts` | Xuất toàn bộ gói |
| `shared/src/constants/enums.ts` | Enum nghiệp vụ dùng chung: `UserRole`, `ActivityType`, `GoalType`, `HabitFrequency`, `NotificationType`, `CalendarRecurrence`… |
| `shared/src/constants/features.ts` | Danh mục cờ tính năng và phụ thuộc |
| `shared/src/constants/admin-audit.ts` | Danh mục thao tác quản trị được ghi nhật ký |
| `shared/src/schemas/*.schema.ts` | Schema Zod cho dữ liệu vào của **mọi** endpoint, FE dùng để kiểm form, BE dùng để validate request — một bộ luật cho hai phía |
| `shared/src/date/local-date.ts` | `toLocalDate`, cộng trừ ngày, đầu tuần — nền tảng của quy ước "một ngày học" |
| `shared/src/encoding/base64.ts` | Mã hoá/giải mã base64 dùng chung cho tệp và ảnh |

Các file `shared` còn lại thuộc từng tính năng và được liệt kê trong tệp chi tiết tương ứng.
