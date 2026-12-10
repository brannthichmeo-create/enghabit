# 12. Cửa hàng, Ví và Kho vật phẩm

> **Màn hình:** `/shop`, `/wallet`, `/inventory`; quản trị ở `/admin/shop` · **Module BE:** `shop` ·
> **Cờ tính năng:** `SHOP` (phụ thuộc `REWARDS`) · **Ai dùng:** người học; quản trị viên soạn danh mục ·
> **Đặc tả sâu:** `docs/ke-hoach-cua-hang-vat-pham.md`, `docs/logic-nghiep-vu/shop.md`

## 1. Mục đích

Đầu ra thứ hai của xu (sau vật phẩm giữ chuỗi): người học dùng xu mua **vật phẩm trang trí** (linh
vật, khung viền ảnh đại diện…), xem lịch sử thu chi và chọn vật phẩm hiển thị. Ba màn chung một
tính năng vì mua một món là cả ba phải đổi.

## 2. Nghiệp vụ và logic

### 2.1 Mua vật phẩm

| Quy tắc | Cách làm |
| --- | --- |
| **Không ghi `activity_logs`**, không cộng XP | Mua linh vật không giúp ai nhớ thêm từ |
| Mỗi vật phẩm mua **một lần vĩnh viễn** | Khoá `dedupe_key = SHOP_ITEM:<itemId>` của `coin_transactions` |
| Trừ xu = ghi **một dòng âm** | Số dư vẫn là `SUM(amount)` |
| Kiểm số dư + ghi dòng trừ trong **một transaction có `SELECT ... FOR UPDATE`** trên dòng người dùng | Hai lệnh mua hai món **khác nhau** cùng lúc thì khoá `dedupe_key` không cứu được |
| `price_paid` lưu giá **lúc mua** | Quản trị viên đổi giá sau đó không làm sai lịch sử ví |

Các bước: vật phẩm không tồn tại / ngừng bán → 404; đã sở hữu → 409; thiếu xu → 400 "Cần N xu, bạn
mới có M"; đủ → ghi dòng −giá rồi ghi `user_items`.

### 2.2 Yêu thích, kho và chọn dùng

- **Yêu thích** độc lập với sở hữu; API nhận **trạng thái đích** (`favorite: true/false`), không phải
  lệnh đảo — bấm nhanh hai lần vẫn đúng.
- **Mỗi loại dùng đúng một vật phẩm**, ép bằng khoá chính `(user_id, type_id)` của
  `user_equipped_items` — xoá-rồi-ghi trong code thì hai request cùng lúc để lại hai dòng.
- Danh mục **loại** nằm dưới DB (quản trị viên tự thêm loại mới không cần deploy). FE chỉ biết hiển
  thị các `slug` có trong `KnownItemSlug` và **có nhánh mặc định**: loại lạ vẫn mua, vẫn chọn dùng
  được, chỉ chưa gắn vào đâu trong giao diện.

### 2.3 Khung viền ảnh đại diện (`AVATAR_FRAME`)

Loại vật phẩm duy nhất **người khác nhìn thấy**:

- Khung là PNG vuông, tâm trong suốt, phủ lên avatar, to hơn avatar đúng `AVATAR_FRAME_SCALE` lần.
  Chưa đeo khung thì `Avatar` vẽ vòng trắng bằng CSS (khung mặc định không phải vật phẩm).
- Khung người khác đi kèm DTO (`avatarFrameUrl` ở bài đăng, bảng xếp hạng, thành viên nhóm), lấy
  qua `getEquippedFrameUrls` — **một truy vấn cho cả trang**.
- Khung của chính mình đọc từ kho (`useMyFrameUrl`). Đổi khung thì làm mới cả cache cộng đồng, bảng
  xếp hạng, nhóm.
- Tắt `SHOP` là ẩn khung của **mọi người**; bật lại là hiện lại.

### 2.4 Ví

Không có bảng ví: số dư và lịch sử chính là `coin_transactions`. Bộ lọc Thu = `amount > 0`, Chi =
`amount <= 0` (dòng 0 xu của vật phẩm miễn phí thuộc Chi, nếu không sẽ mất khỏi cả hai tab).

### 2.5 Ảnh vật phẩm và danh mục

- `GET /shop/items/:id/image` **công khai** (thẻ `<img>` không gửi được token; ảnh là tranh minh hoạ
  do quản trị viên soạn), mount trước nhánh có guard, URL mang `?v=<updated_at>` nên cache một năm,
  header `Cross-Origin-Resource-Policy: cross-origin`.
- Danh mục mẫu nằm **trong mã nguồn** (`shop.catalog-data.ts`) và server **tự nạp phần còn thiếu**
  mỗi lần khởi động; không ghi đè giá quản trị viên đã sửa. Ảnh linh vật và khung mẫu **do code tự
  vẽ** (PNG nền trong suốt), không tải từ trang ngoài.
- Không xoá được thứ người dùng đã trả xu để có: vật phẩm đã bán chỉ ngừng bán bằng `is_active`.

## 3. Dữ liệu

| Bảng | Tác dụng |
| --- | --- |
| `shop_item_types` | Loại: `slug` (MASCOT, AVATAR_FRAME…), tên, `is_active` |
| `shop_items` | Vật phẩm: tên, mô tả, `price` (0 hợp lệ), `is_active` |
| `shop_item_images` | Ảnh blob (≤ 300 KB), bảng riêng |
| `user_items` | Sở hữu: unique `(user_id, item_id)`, `price_paid` |
| `user_item_favorites` | Yêu thích |
| `user_equipped_items` | Đang dùng: khoá chính `(user_id, type_id)` |
| `coin_transactions` | Dòng âm khi mua (chung sổ cái với Phần thưởng) |

## 4. API

| Method + đường dẫn | Việc |
| --- | --- |
| `GET /shop/types` | Loại đang bán |
| `GET /shop/items` | Vật phẩm kèm `isOwned`, `isFavorite`, `isEquipped`; lọc theo loại, yêu thích, đã sở hữu, `hideOwned`, tên |
| `POST /shop/items/:id/buy` | Mua |
| `PUT /shop/items/:id/favorite` | Đặt trạng thái yêu thích |
| `GET /shop/inventory` | Kho + vật phẩm đang dùng theo loại |
| `PUT /shop/equipped/:typeId`, `DELETE /shop/equipped/:typeId` | Chọn dùng / gỡ |
| `GET /shop/wallet` | Số dư, tổng thu, tổng chi, lịch sử (lọc Thu/Chi, phân trang) |
| `GET /shop/items/:id/image` | Ảnh vật phẩm (công khai) |

Endpoint quản trị `/admin/shop/*` xem ở [21](21-quan-tri-he-thong.md).

## 5. File backend

| File | Tác dụng |
| --- | --- |
| `be/src/modules/shop/shop.routes.ts` | Hai router: `shopImageRoutes` (ảnh công khai, ghi đè CORP) và `shopRoutes` (`requireRole(USER)`) |
| `be/src/modules/shop/shop.controller.ts` | `listTypes`, `listItems`, `buyItem`, `setFavorite`, `getInventory`, `equipItem`, `unequipItem`, `getWallet`, `getItemImage` |
| `be/src/modules/shop/shop.service.ts` | Nghiệp vụ mua (transaction + khoá dòng), yêu thích, kho, chọn dùng (upsert theo khoá chính), ví (tên vật phẩm lấy từ `dedupe_key`, một truy vấn), `imageUrlFor`, `getCoinBalance` |
| `be/src/modules/shop/shop.frame.ts` | `getEquippedFrameUrls(userIds)` — khung đang đeo của nhiều người, một truy vấn; tắt `SHOP` trả rỗng |
| `be/src/modules/shop/shop.catalog-data.ts` | Danh mục mẫu: các loại, linh vật, khung |
| `be/src/modules/shop/shop.catalog.ts` | `seedShopCatalog` — nạp phần còn thiếu, có đường nhanh khi đã đủ, không ghi đè |
| `be/src/modules/shop/shop.mascot-image.ts` | `makeMascotPng` — tự vẽ PNG linh vật |
| `be/src/modules/shop/shop.frame-image.ts` | `makeFramePng` — tự vẽ PNG khung theo đúng `AVATAR_FRAME_SCALE` |
| `be/src/scripts/seed-shop.ts` | Lệnh `db:seed-shop` chạy tay `seedShopCatalog` |
| `be/src/modules/admin/admin-shop.service.ts` | CRUD danh mục cho quản trị viên |

## 6. File frontend

| File | Tác dụng |
| --- | --- |
| `fe/src/features/shop/components/ShopPage.tsx` | Cửa hàng: lọc theo loại, yêu thích, tìm tên, ẩn món đã có; lưới `ShopItemCard` |
| `fe/src/features/shop/components/ShopItemCard.tsx` | Thẻ một vật phẩm: ảnh, giá, nút Mua / Yêu thích / Dùng |
| `fe/src/features/shop/components/InventoryPage.tsx` | Kho: vật phẩm đã mua và đã thích, chọn một vật phẩm mỗi loại để dùng |
| `fe/src/features/shop/components/WalletPage.tsx` | Ví: số dư, tổng thu/chi, lịch sử có tab Tất cả / Thu / Chi |
| `fe/src/features/shop/components/EquippedMascot.tsx` | Vẽ linh vật đang dùng (ở Tổng quan và trang cá nhân) |
| `fe/src/features/shop/shop.api.ts` | Hàm gọi `/shop/*`; `withImageSrc` ghép URL ảnh với `API_BASE_URL` |
| `fe/src/features/shop/shop.hooks.ts` | `shopKeys`; `useShopTypes`, `useShopItems`, `useInventory`, `useWallet`, `useBuyItem` (làm mới `shop` + `rewards`), `useSetFavorite`, `useEquipItem`/`useUnequipItem` (làm mới `shop`, `community`, `leaderboard`, `groups`), `useMyFrameUrl` |
| `fe/src/shared/components/Sidebar.tsx` (`Avatar`) | Chỗ duy nhất vẽ khung viền |

## 7. File dùng chung (`shared`)

| File | Tác dụng |
| --- | --- |
| `shared/src/shop/shop.ts` | `shopItemDedupeKey`, `KnownItemSlug`, `isKnownItemSlug`, `AVATAR_FRAME_SCALE`, `SHOP_IMAGE_MAX_BYTES`, `parseShopImageDataUrl`, `SHOP_LIMITS`, `ITEM_SLUG_PATTERN` |
| `shared/src/schemas/shop.schema.ts` | Schema query, mua, yêu thích, CRUD quản trị; kiểu `ShopItemView`, `InventoryView`, `WalletView`, `PurchaseResult` |

## 8. Luồng lấy dữ liệu — mua một vật phẩm

```mermaid
sequenceDiagram
    autonumber
    participant UI as ShopItemCard
    participant BE as shop.service.buyItem
    participant DB as MySQL
    UI->>BE: POST /shop/items/:id/buy
    BE->>DB: BEGIN; SELECT ... FROM users WHERE id = ? FOR UPDATE
    BE->>DB: Vật phẩm còn bán? Đã sở hữu? SUM(coin_transactions)
    BE->>DB: INSERT coin_transactions(−giá, SHOP_ITEM:<id>)
    BE->>DB: INSERT user_items(price_paid)
    BE->>DB: COMMIT
    BE-->>UI: Số dư mới
    UI->>UI: Làm mới shopKeys + rewardsKeys (số xu trên thanh trên cùng)
```

## 9. Liên quan

Xu đến từ [11](11-phan-thuong.md). Khung viền hiện ở [13](13-bang-xep-hang.md),
[16](16-cong-dong.md), [17](17-nhom-lop.md).
