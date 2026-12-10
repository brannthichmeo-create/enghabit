# ENGHABIT

Ứng dụng xây dựng thói quen học tiếng Anh — học từ vựng, ôn flashcard, theo dõi chuỗi ngày
học và thống kê tiến độ.

Quy ước code và lý do đằng sau: [CLAUDE.md](CLAUDE.md).

Chạy trên máy dùng **MySQL của XAMPP** — không cần mạng, không cần tài khoản dịch vụ nào.

---

## Quy ước đọc

**⊞** = phím Windows (hình 4 ô vuông, giữa `Ctrl` và `Alt`).

Chép lệnh: bôi đen → `Ctrl` + `C` → sang PowerShell **bấm chuột phải** → `Enter`.

Lệnh chạy xong khi cửa sổ hiện lại dấu `>`. Chưa thấy thì đợi, đừng gõ chồng lệnh.

---

## Bước 1 — Cài phần mềm

### 1.1. Node.js

1. Vào `nodejs.org` → bấm **Download Node.js (LTS)**
2. Mở file trong thư mục **Downloads** (tên dạng `node-v22...msi`)
3. **Next** → tích **I accept the terms...** → **Next** 3 lần
4. Màn hình *Tools for Native Modules*: **không tích ô nào** → **Next**
5. **Install** → *Do you want to allow...* bấm **Yes** → **Finish**

### 1.2. Git

1. Vào `git-scm.com/downloads` → **Download for Windows** → **64-bit Git for Windows Setup**
2. Mở file vừa tải
3. Bấm **Next** liên tục (~10 lần, giữ nguyên mọi lựa chọn) → **Install** → **Finish**

### 1.3. XAMPP

1. Vào `apachefriends.org` → **XAMPP for Windows**
2. Mở file vừa tải → cảnh báo *User Account Control* bấm **OK**
3. **Next** 5 lần (thư mục để nguyên `C:\xampp`) → **Install** → **Finish**

### 1.4. Khởi động lại máy

Bắt buộc. Bỏ qua thì máy chưa nhận phần mềm vừa cài.

---

## Bước 2 — Mở PowerShell

Bấm **⊞** → gõ `powershell` → `Enter`.

Kiểm tra Node.js:

```powershell
node -v
```

Hiện dãy số kiểu `v22.14.0` là đạt. Hiện *not recognized* thì quay lại Bước 1.

Cài pnpm:

```powershell
npm install -g pnpm
```

---

## Bước 3 — Tải mã nguồn

```powershell
cd $HOME\Desktop
git clone https://github.com/brannthichmeo-create/enghabit.git
cd enghabit
```

Dòng lệnh giờ kết thúc bằng `...\Desktop\enghabit>`.

Lỡ đóng cửa sổ thì mở lại rồi gõ `cd $HOME\Desktop\enghabit`.

---

## Bước 4 — Chuẩn bị database

### 4.1. Bật MySQL

1. Bấm **⊞** → gõ `xampp` → `Enter`
2. Dòng **Apache** bấm **Start**, dòng **MySQL** bấm **Start**
3. Hộp thoại tường lửa → **Allow access**
4. Hai dòng chuyển **nền xanh lá** là xong

### 4.2. Tạo database rỗng

1. Dòng **MySQL** bấm **Admin** → trình duyệt mở **phpMyAdmin**
   *(không tự mở thì vào `localhost/phpmyadmin`)*
2. Cột trái → **New**
3. Ô **Database name** → gõ `enghabit`
4. Ô **Collation** → gõ `utf8mb4_uni` để lọc → chọn **utf8mb4_unicode_ci**
5. **Create**

> Chọn sai Collation thì tiếng Việt hiện thành `?????`.

---

## Bước 5 — Tạo file cấu hình

```powershell
Copy-Item be\.env.example be\.env
notepad be\.env
```

Dòng `DATABASE_URL` trong file mẫu đã trỏ sẵn vào MySQL của XAMPP (user `root`, mật khẩu
rỗng — mặc định của XAMPP):

```ini
DATABASE_URL="mysql://root:@localhost:3306/enghabit?connection_limit=5"
```

Chỉ cần sửa khi bạn đã đặt mật khẩu cho `root` trong XAMPP: chèn mật khẩu vào sau
`root:`. Thay hai dòng `JWT_ACCESS_SECRET` và `JWT_REFRESH_SECRET` bằng chuỗi ngẫu nhiên
bất kỳ, đủ dài.

`Ctrl` + `S` để lưu, `Alt` + `F4` để đóng. Các dòng khác giữ nguyên.

---

## Bước 6 — Cài đặt và nạp dữ liệu

Chép **từng lệnh một**, đợi dấu `>` quay lại mới sang lệnh tiếp.

```powershell
pnpm install
```

```powershell
pnpm build:shared
```

```powershell
pnpm hooks:install
```

```powershell
pnpm db:deploy
```

```powershell
pnpm db:seed
```

`pnpm hooks:install` chạy **một lần trên mỗi máy** (`pnpm install` cũng tự bật, lệnh này để chắc chắn).

Mỗi máy có database riêng trong XAMPP: dữ liệu tạo trên máy này không hiện ở máy khác.

Sau `pnpm db:seed`: 9 tài khoản, 5 chủ đề, 40 từ vựng, 45 ngày lịch sử học mẫu.

### Kiểm tra bảng mã

```powershell
pnpm db:studio
```

Mở `localhost:5555` → bảng **User** → cột `name`. Thấy `Quản trị viên`,
`Nguyễn Minh Anh` đủ dấu là đạt. Thấy `?????` thì xem [bảng lỗi](#gặp-lỗi).

Xem xong bấm `Ctrl` + `C` để tắt — Prisma Studio giữ kết nối tới database.

---

## Bước 7 — Chạy chương trình

Cần **hai cửa sổ PowerShell**.

Cửa sổ 1:

```powershell
pnpm dev:be
```

Cửa sổ 2 — bấm **⊞** → `powershell` → `Enter`, rồi:

```powershell
cd $HOME\Desktop\enghabit
pnpm dev:fe
```

> Hai cửa sổ này **không** quay lại dấu `>` mà đứng yên. Đó là chương trình đang chạy.
> Đóng cửa sổ là tắt chương trình.

Mở trình duyệt vào `localhost:5180`.

---

## Đăng nhập

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị viên | `admin@enghabit.com` | `A1234567` |
| Người học (có sẵn dữ liệu) | `user@enghabit.com` | `A1234567` |
| Tài khoản trắng | `newbie@enghabit.com` | `A1234567` |

---

## Tắt chương trình

1. Cả hai cửa sổ PowerShell: `Ctrl` + `C`, hỏi thì gõ `Y` + `Enter`
2. Mở XAMPP Control Panel, bấm **Stop** ở **MySQL** và **Apache**

---

## Những lần sau

1. Mở XAMPP → **Start** ở dòng **MySQL**
2. Hai cửa sổ PowerShell, mỗi cửa sổ `cd $HOME\Desktop\enghabit`, rồi `pnpm dev:be` và
   `pnpm dev:fe`
3. Trình duyệt vào `localhost:5180`

---

## Cập nhật khi có bản mới

1. **Tắt** hai cửa sổ đang chạy `pnpm dev:be` và `pnpm dev:fe` (`Ctrl` + `C`). Chương trình
   đang chạy không tự nạp lại phần vừa kéo về, và trên Windows còn giữ khoá file khiến
   bước cập nhật Prisma lỗi `EPERM`.
2. MySQL của XAMPP đang bật, rồi:

   ```powershell
   git pull
   ```

3. Chạy lại `pnpm dev:be` và `pnpm dev:fe` như Bước 7.

Hook sau `git pull` (cả `git pull --rebase`) tự chạy phần cần chạy:

| Commit đụng vào | Hook chạy |
|---|---|
| `package.json`, `pnpm-lock.yaml` | `pnpm install` |
| `shared/` | `pnpm build:shared` |
| `be/prisma/` | `prisma migrate deploy` + `prisma generate` |

Kéo code bằng cách khác (GitHub Desktop, nút Sync của VS Code, tải zip) hay hook lỗi giữa
chừng cũng không sao: `pnpm dev:be` và `pnpm dev:fe` tự kiểm tra trước khi chạy — thư viện,
bản build của `shared`, Prisma Client, migration — và chạy bù bước còn thiếu. Dòng
`[preflight] Đã đồng bộ.` là máy đã khớp với mã nguồn.

Hook **không** chạy seed. Muốn nạp lại dữ liệu mẫu thì tự gọi `pnpm db:seed`. Vật phẩm cửa
hàng mới thì không cần: backend tự nạp phần còn thiếu mỗi lần khởi động.

Kéo về mà vẫn thấy giao diện cũ:

1. `git log -1` — commit trên cùng có đúng là bản mới không
2. Tắt cả hai cửa sổ, chạy `pnpm sync`, rồi chạy lại Bước 7
3. Trình duyệt bấm `Ctrl` + `Shift` + `R` để tải lại không dùng cache

---

## Gặp lỗi

| Màn hình hiện gì | Làm gì |
|---|---|
| `pnpm : not recognized` | Đóng PowerShell, mở lại, gõ `npm install -g pnpm` |
| `Can't reach database server` | Mở XAMPP bấm **Start** ở **MySQL** |
| `Too many connections` | Đóng bớt Prisma Studio; kiểm `connection_limit=5` có trong `DATABASE_URL` |
| `Unknown database 'enghabit'` | Làm lại mục 4.2 |
| `Access denied for user 'root'` | Chép lại dòng `DATABASE_URL` ở Bước 5 |
| `cổng 4000 đang bị tiến trình PID … giữ` | Bản cũ còn chạy ngầm dù cửa sổ đã đóng. Gõ đúng lệnh `taskkill /PID … /T /F` mà dòng báo lỗi in ra, rồi chạy lại |
| `cổng 5180 đang bị tiến trình PID … giữ` | Cửa sổ `pnpm dev:fe` cũ còn chạy ngầm, hoặc một chương trình khác dùng cổng 5180 — dòng báo lỗi in tên chương trình và lệnh tắt |
| Trình duyệt báo *không thể truy cập trang* | Chạy lại `pnpm dev:fe` |
| Trang trắng, hoặc lỗi `does not provide an export named` | `Ctrl` + `C` cả hai cửa sổ, chạy `pnpm sync`, làm lại Bước 7 |
| `EPERM: operation not permitted, rename … query_engine` | Một tiến trình khác đang giữ file Prisma (Prisma Studio, backend cũ chạy ngầm) — tắt nó rồi chạy lại |
| Tiếng Việt thành `?????` | phpMyAdmin → database `enghabit` → **Operations** → **Drop**, làm lại 4.2, rồi chạy lại `pnpm db:deploy` và `pnpm db:seed` |
| Nút **Start** MySQL trong XAMPP bật rồi tắt ngay | Máy đã có MySQL khác chiếm cổng 3306, tắt nó đi |

**Xem thẳng dữ liệu:** `pnpm db:studio` → `localhost:5555`. Xem xong `Ctrl` + `C`.
