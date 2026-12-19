# THIẾT KẾ WIREFRAME, LUỒNG UX & HỆ THỐNG CSS MODULES
## Hệ thống Đặt sân Cầu lông Trực tuyến — SportSlot (GR2)

---

### Thông tin tài liệu

| Hạng mục | Nội dung |
| :--- | :--- |
| **Sản phẩm** | **SportSlot** |
| **Stack Frontend đã chốt** | **React 18+ (Vite, TypeScript)** + **React Router v6** + **CSS thuần & CSS Modules (`*.css`, `*.module.css`)** — **KHÔNG cài đặt hoặc phụ thuộc Tailwind CSS** |
| **Tài liệu liên quan** | [docs/01-srs.md](./01-srs.md) · [docs/api/openapi.yaml](./api/openapi.yaml) · [docs/04-realtime-events.md](./04-realtime-events.md) |

---

## 1. Kiến trúc CSS thuần & CSS Modules (Không dùng Tailwind CSS)

### 1.1. Cấu trúc thư mục Styling

```text
frontend/src/
├── styles/
│   ├── reset.css                    # Box-sizing, reset margin/button/input cơ bản
│   ├── tokens.css                   # Toàn bộ CSS Custom Properties (màu, spacing, font, z-index)
│   └── globals.css                  # Typography cơ bản, lớp tiện ích tối thiểu (.container, .srOnly)
├── components/
│   ├── Button/
│   │   ├── Button.tsx
│   │   └── Button.module.css
│   ├── Modal/
│   │   ├── Modal.tsx
│   │   └── Modal.module.css
│   └── StatusBadge/
│       ├── StatusBadge.tsx
│       └── StatusBadge.module.css
└── features/
    ├── venues/
    │   ├── VenueListPage.tsx
    │   ├── VenueListPage.module.css
    │   ├── VenueDetailPage.tsx
    │   ├── ScheduleGrid.tsx
    │   └── ScheduleGrid.module.css  # CSS chuyên biệt cho lưới 34 cột sticky + cuộn ngang
    ├── bookings/
    ├── matchmaking/
    ├── owner/
    └── admin/
```

### 1.2. Bộ Design Tokens chuẩn (`src/styles/tokens.css`)

```css
/* src/styles/tokens.css — Nguồn chân lý duy nhất cho màu sắc, spacing & typography */
:root {
  /* 1. Màu thương hiệu & trung tính (Nền sáng, dễ đọc ngoài sân cầu lông) */
  --color-primary: #1d4ed8;
  --color-primary-hover: #1e40af;
  --color-primary-soft: #eff6ff;
  --color-bg-page: #f8fafc;
  --color-bg-surface: #ffffff;
  --color-bg-subtle: #f1f5f9;
  --color-border: #e2e8f0;
  --color-border-strong: #cbd5e1;
  --color-text-primary: #0f172a;
  --color-text-secondary: #475569;
  --color-text-muted: #64748b;

  /* 2. Bảng 5 màu trạng thái ô lịch 30 phút (Tương phản đạt chuẩn WCAG AA) */
  /* [1] Trống (AVAILABLE) */
  --slot-available-bg: #ffffff;
  --slot-available-border: #cbd5e1;
  --slot-available-text: #0f172a;
  --slot-available-hover-bg: #ecfdf5;
  --slot-available-hover-border: #10b981;

  /* [2] Đang chọn bởi tôi (SELECTED) */
  --slot-selected-bg: #1d4ed8;
  --slot-selected-border: #1e3a8a;
  --slot-selected-text: #ffffff;

  /* [3] Người khác đang giữ chỗ tạm (HELD — TTL 5 phút) */
  --slot-held-bg: #fef3c7;
  --slot-held-border: #f59e0b;
  --slot-held-text: #92400e;

  /* [4] Đã đặt / Chờ chủ sân duyệt (BOOKED: PENDING_CONFIRMATION / CONFIRMED) */
  --slot-booked-bg: #fee2e2;
  --slot-booked-border: #ef4444;
  --slot-booked-text: #991b1b;

  /* [5] Đóng cửa / Bảo trì / Đã qua giờ (CLOSED) */
  --slot-closed-bg: #e2e8f0;
  --slot-closed-border: #cbd5e1;
  --slot-closed-text: #64748b;

  /* Nhấn mạnh khung giờ cao điểm (PEAK) */
  --slot-peak-dot: #ea580c;

  /* 3. Màu ngữ nghĩa cho Badge trạng thái đơn & cảnh báo */
  --color-success-bg: #dcfce7;
  --color-success-text: #166534;
  --color-warning-bg: #fef3c7;
  --color-warning-text: #92400e;
  --color-danger-bg: #fee2e2;
  --color-danger-text: #991b1b;
  --color-info-bg: #dbeafe;
  --color-info-text: #1e40af;
  --color-neutral-bg: #f1f5f9;
  --color-neutral-text: #475569;

  /* 4. Spacing scale (Bội số 4px) */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;

  /* 5. Typography */
  --font-sans: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;
  --text-xs: 0.75rem;    /* 12px */
  --text-sm: 0.875rem;   /* 14px */
  --text-base: 1rem;     /* 16px */
  --text-lg: 1.125rem;   /* 18px */
  --text-xl: 1.25rem;    /* 20px */
  --text-2xl: 1.5rem;    /* 24px */

  /* 6. Bo góc, Đổ bóng & Kích thước lưới lịch */
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --radius-full: 9999px;
  --shadow-sm: 0 1px 2px rgba(15, 23, 42, 0.06);
  --shadow-md: 0 4px 12px rgba(15, 23, 42, 0.10);
  --shadow-sticky-col: 4px 0 8px -2px rgba(15, 23, 42, 0.08);
  --shadow-sticky-footer: 0 -4px 16px rgba(15, 23, 42, 0.10);

  /* Kích thước cố định cho ma trận ~34 cột slot */
  --grid-court-col-width: 132px;
  --grid-slot-col-width: 68px;
  --grid-row-height: 52px;

  /* 7. Phân tầng Z-index chuẩn (tránh đè lớp giữa sticky & modal) */
  --z-grid-header: 20;
  --z-grid-sticky-col: 25;
  --z-grid-corner: 30;
  --z-app-navbar: 40;
  --z-sticky-footer: 50;
  --z-modal-backdrop: 100;
  --z-toast: 200;

  /* 8. Breakpoints tham chiếu (dùng trong @media)
     sm: 640px | md: 768px | lg: 1024px | xl: 1280px */
}
```

### 1.3. Quy ước đặt tên & Viết `*.module.css`

1. **Tên file khớp 1-1 với Component:** `ScheduleGrid.tsx` đi kèm `ScheduleGrid.module.css`.
2. **Đặt tên class `camelCase` theo vai trò ngữ nghĩa:** `.gridContainer`, `.courtStickyCell`, `.slotCell`, `.stickyFooter`, `.countdownUrgent`.
3. **Biểu diễn trạng thái bằng thuộc tính `data-*` kết hợp CSS Module:** Thay vì nối chuỗi nhiều class rối mắt, component gắn `data-status="AVAILABLE" | "SELECTED" | "HELD" | "BOOKED" | "CLOSED"` để CSS chọn rõ ràng `.slotCell[data-status="HELD"] { ... }`.
4. **Cấm dùng `!important` và cấm hard-code mã màu Hex trong `.module.css`:** Mọi màu, khoảng cách, z-index đều tham chiếu qua `var(--...)` từ `tokens.css`.
5. **Số đếm ngược & Giá tiền:** Luôn đặt `font-variant-numeric: tabular-nums;` để đồng hồ `04:59 -> 04:58` và bảng giá không bị giật độ rộng theo từng giây.

---

## 2. Sơ đồ Route React Router (Sitemap & Phân quyền Route)

```mermaid
flowchart LR
    ROOT["/ (Redirect -> /venues)"]

    subgraph Public["PublicRoute (Khách & Mọi vai trò)"]
        P1["/venues (Tìm & lọc sân)"]
        P2["/venues/:venueId (Chi tiết & Lưới lịch 30p Realtime)"]
        P3["/matches (Danh sách kèo mở)"]
        P4["/matches/:matchId (Chi tiết kèo)"]
        P5["/login & /register (GuestOnlyRoute)"]
        P6["/forbidden (403 — Không đủ quyền)"]
    end

    subgraph PlayerR["ProtectedRoute(PLAYER)"]
        PL1["/my-bookings (Lịch đặt của tôi & Huỷ sân)"]
        PL2["/my-bookings/:id (Chi tiết đơn & Lịch sử trạng thái)"]
        PL3["/my-matches (Kèo tôi tạo / Kèo tôi xin vào & Duyệt)"]
        PL4["/profile (Hồ sơ & Lịch sử No-show)"]
    end

    subgraph OwnerR["ProtectedRoute(OWNER)"]
        OW1["/owner/venues (Danh sách cơ sở của tôi)"]
        OW2["/owner/venues/new (Tạo cơ sở mới)"]
        OW3["/owner/venues/:venueId/manage (Sân con, Giờ mở, Bảng giá)"]
        OW4["/owner/bookings (Quản lý đơn: Duyệt/Huỷ sự cố/Hoàn thành/No-show)"]
        OW5["/owner/dashboard [Phase 4 - Optional]"]
    end

    subgraph AdminR["ProtectedRoute(ADMIN)"]
        AD1["/admin/venues (Kiểm duyệt cơ sở chờ duyệt)"]
        AD2["/admin/users (Quản lý tài khoản & Khoá/Mở)"]
    end

    ROOT --> Public
    ROOT --> PlayerR
    ROOT --> OwnerR
    ROOT --> AdminR
```

### Quy tắc điều hướng của Route Guards

| Guard Component | Hành vi khi chưa đăng nhập | Hành vi khi sai vai trò (`role`) | Ghi chú UX |
| :--- | :--- | :--- | :--- |
| `PublicRoute` | Cho phép truy cập bình thường | Cho phép mọi vai trò | Nếu đã đăng nhập, Navbar tự hiển thị menu tương ứng vai trò (`PLAYER` / `OWNER` / `ADMIN`). |
| `GuestOnlyRoute` (`/login`, `/register`) | Cho phép truy cập | Tự chuyển hướng về trang chính theo vai trò (`PLAYER -> /venues`, `OWNER -> /owner/bookings`, `ADMIN -> /admin/venues`). | Hỗ trợ query `?redirect=...` để quay lại đúng trang đặt sân vừa xem sau khi đăng nhập. |
| `ProtectedRoute(roles)` | Lưu URL hiện tại và chuyển về `/login?redirect=<path>` | Chuyển tới `/forbidden` kèm nút quay về trang chính theo vai trò. | Tự động chạy interceptor làm mới JWT (`POST /auth/refresh`) khi Access Token 15 phút hết hạn; nếu Refresh Token thất bại hoặc tài khoản bị `LOCKED`, xoá phiên và đẩy về `/login`. |

---

## 3. Thiết kế Wireframe & Luồng tương tác cho 6 Màn hình lõi

---

### Màn hình 1: Trang Tìm kiếm & Lọc sân (`PLAYER` / Public — `/venues`)

**API liên kết:** `GET /api/v1/venues`

```text
+------------------------------------------------------------------------------------+
| [SportSlot]   Tìm sân   Ghép kèo          [Lịch của tôi] [Hồ sơ (NS: 0)] [Đăng xuất]|
+------------------------------------------------------------------------------------+
|  TÌM SÂN CẦU LÔNG TRỐNG THEO THỜI GIAN THỰC                                         |
|  +-------------------------------------------+  [Quận/Huyện v]  [Sắp xếp: Mới nhất v]|
|  | Q Nhập tên sân hoặc địa chỉ...            |                                       |
|  +-------------------------------------------+                                       |
|  Giá/giờ: [ 50.000 ] — [ 150.000 ] VNĐ   Tiện ích: [x] Gửi xe  [ ] Phòng tắm  [ ] Nước|
|                                                         [Xoá bộ lọc]  [Áp dụng lọc]  |
+------------------------------------------------------------------------------------+
|  Tìm thấy 18 cơ sở đang hoạt động                                                   |
|                                                                                     |
|  +-------------------------------+  +-------------------------------+               |
|  | Sân Cầu Lông Bách Khoa Arena  |  | CLB Cầu Lông Định Công        |               |
|  | [Tự xác nhận]   6 sân hoạt động|  | [Chủ sân duyệt]  4 sân hoạt động             |
|  | Hai Bà Trưng, Hà Nội          |  | Hoàng Mai, Hà Nội             |               |
|  | 80.000 - 120.000 VNĐ/giờ      |  | 70.000 - 110.000 VNĐ/giờ      |               |
|  | [Gửi xe] [Phòng tắm] [Wifi]   |  | [Gửi xe] [Căng tin]           |               |
|  |            [Xem lịch trống ->]|  |            [Xem lịch trống ->]|               |
|  +-------------------------------+  +-------------------------------+               |
|                                                                                     |
|                       [ < Trước ]   1   [2]   3   [ Sau > ]                         |
+------------------------------------------------------------------------------------+
```

- **Hành vi tương tác chính:**
  - Đồng bộ toàn bộ bộ lọc với URL query (`?q=...&district=...&max_price=...&amenities=...&page=1`) để chia sẻ link hoặc nhấn nút Back trình duyệt không mất bộ lọc.
  - Ô tìm kiếm `q` áp dụng **debounce 300ms** trước khi gọi API.
  - Badge **`Tự xác nhận`** hiển thị nổi bật với các cơ sở có `auto_confirm = true`.
- **Trạng thái hệ thống:**
  - **Loading:** Hiển thị 6 Skeleton Card (shimmer animation bằng CSS `@keyframes` thuần) giữ nguyên kích thước lưới để không gây giật bố cục (CLS = 0).
  - **Empty:** Khối trống ở giữa màn hình kèm thông điệp *"Không tìm thấy cơ sở nào phù hợp bộ lọc"* và nút **"Xoá toàn bộ bộ lọc"**.
  - **Error:** Banner lỗi nền `--color-danger-bg` kèm nút **"Thử lại"**.

---

### Màn hình 2: Trang Chi tiết cơ sở & Lưới lịch 30 phút Realtime (`PLAYER` — `/venues/:venueId`)

**API & Realtime liên kết:** `GET /venues/{venueId}`, `GET /venues/{venueId}/availability?date=...`, Socket.IO `/schedule` (`schedule:join`, `slot:updated`), `POST /bookings/hold`, `POST /bookings/{id}/submit`, `POST /bookings/{id}/cancel`.

```text
+------------------------------------------------------------------------------------+
| <- Quay lại tìm sân      Sân Cầu Lông Bách Khoa Arena         [● Trực tuyến]        |
| Số 1 Đại Cồ Việt, Hai Bà Trưng · Mở cửa 05:00 - 22:00 · [Chủ sân duyệt (<= 30p)]    |
+------------------------------------------------------------------------------------+
| Chọn ngày (14 ngày tới):                                                            |
| [Hôm nay 19/12] [T7 20/12] [CN 21/12] [T2 22/12] ... [Chọn lịch]                    |
|                                                                                     |
| Nhảy nhanh: [Sáng 05:00] [Chiều 13:00] [Tối cao điểm 17:00]                         |
| Chú giải: [ ] Trống   [■] Đang chọn   [▒] Đang giữ (5p)   [▓] Đã đặt   [X] Đóng cửa |
|           • Chấm cam = Giờ cao điểm (PEAK) · Chọn 2-8 ô liền nhau (60p - 4 giờ)     |
+------------------------------------------------------------------------------------+
| LƯỚI LỊCH 30 PHÚT (~34 CỘT — CỘT TÊN SÂN CỐ ĐỊNH, VÙNG Ô CUỘN NGANG MƯỢT)           |
| +-------------+-------------------------------------------------------------------+ |
| | Sân \ Giờ   | 16:00 | 16:30 | 17:00•| 17:30•| 18:00•| 18:30•| 19:00•| 19:30•| > | |
| +-------------+-------+-------+-------+-------+-------+-------+-------+-------+---+ |
| | Sân 1 (PVC) |  40k  | [■40k]| [■60k]| [■60k]|  60k  |  60k  | ▒ Giữ | ▒ Giữ |   | |
| | (sticky)    |       | Chọn  | Chọn  | Chọn  |       |       | 03:42 | 03:42 |   | |
| +-------------+-------+-------+-------+-------+-------+-------+-------+-------+---+ |
| | Sân 2 (PVC) |  40k  |  40k  | ▓ Đặt | ▓ Đặt | ▓ Đặt |  60k  |  60k  |  60k  |   | |
| | (sticky)    |       |       |       |       |       |       |       |       |   | |
| +-------------+-------+-------+-------+-------+-------+-------+-------+-------+---+ |
| | Sân 3 (BT)  |  XXX  |  XXX  |  XXX  |  XXX  |  XXX  |  XXX  |  XXX  |  XXX  |   | |
| | (Bảo trì)   | Đóng  | Đóng  | Đóng  | Đóng  | Đóng  | Đóng  | Đóng  | Đóng  |   | |
| +-------------+-------+-------+-------+-------+-------+-------+-------+-------+---+ |
|                 <================ Thanh cuộn ngang mượt =================>          |
+------------------------------------------------------------------------------------+
| [STICKY FOOTER BAR — CỐ ĐỊNH ĐÁY MÀN HÌNH (z-index: 50)]                            |
| Trạng thái A (Chưa HOLD):                                                           |
|   Sân 1 · 25/12 · 16:30 - 18:00 (3 slot = 1,5 giờ)                                  |
|   Chi tiết: 1x40.000đ (Thường) + 2x60.000đ (Cao điểm) = 160.000 VNĐ                 |
|                                                      [Bỏ chọn] [Giữ chỗ & Đặt sân]  |
| ----------------------------------------------------------------------------------- |
| Trạng thái B (Đang HOLD — Đã gọi POST /bookings/hold thành công):                   |
|   ⏱ Giữ chỗ còn: 04:52 · Sân 1 (16:30-18:00) · 160.000 VNĐ (Thanh toán tại sân)    |
|   Ghi chú: [ Nhập ghi chú cho chủ sân (tuỳ chọn)... ]                               |
|   * Huỷ miễn phí trước giờ chơi >= 2 giờ             [Huỷ giữ chỗ] [Xác nhận đặt]   |
+------------------------------------------------------------------------------------+
```

#### Đặc tả kỹ thuật CSS Modules cho Lưới lịch 34 cột (`ScheduleGrid.module.css`)
- **Cột tên sân cố định & vùng cuộn ngang mượt:**
  ```css
  .gridScrollViewport {
    overflow-x: auto;
    overflow-y: visible;
    scroll-behavior: smooth;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-bg-surface);
  }
  .courtStickyCell {
    position: sticky;
    left: 0;
    z-index: var(--z-grid-sticky-col);
    min-width: var(--grid-court-col-width);
    background: var(--color-bg-surface);
    box-shadow: var(--shadow-sticky-col);
  }
  .slotCell[data-status="CLOSED"] {
    background: repeating-linear-gradient(
      -45deg,
      var(--slot-closed-bg),
      var(--slot-closed-bg) 6px,
      #f1f5f9 6px,
      #f1f5f9 12px
    );
    cursor: not-allowed;
  }
  ```
- **Hành vi chọn 2–8 ô liền nhau & Đồng bộ Realtime:**
  1. **Desktop & Mobile Selection:** Click ô `AVAILABLE` đầu tiên làm điểm neo (`anchor`), click hoặc kéo chuột (`pointerdown` -> `pointerenter`) sang ô cuối cùng hàng để chọn trọn dải liên tiếp; nếu dải đi qua bất kỳ ô `HELD`/`BOOKED`/`CLOSED` nào thì chặn mở rộng tại ô liền trước.
  2. **Kiểm tra số lượng slot trực tiếp:** Chọn 1 ô (30p) -> hiện gợi ý nhỏ trên Sticky Footer *"Vui lòng chọn tối thiểu 2 ô (60 phút)"* và vô hiệu hoá nút `Giữ chỗ & Đặt sân`; chọn $> 8$ ô -> chặn chọn thêm và hiện cảnh báo *"Tối đa 8 khung giờ (4 giờ) mỗi đơn"*.
  3. **Bắt sự kiện `slot:updated` thời gian thực:** Nếu một ô đang nằm trong tập `SELECTED` của người dùng đột ngột nhận sự kiện `HELD`/`BOOKED` từ người khác -> tự động xoá lựa chọn hiện tại, nhấp nháy viền cam tại ô đó và hiện Toast *"Khung giờ 18:00 vừa được người khác giữ chỗ"*.
  4. **Xử lý xung đột `409 SLOT_UNAVAILABLE`:** Highlight nhấp nháy đỏ các mốc trong `details.conflicting_slots`, tự refetch snapshot và giữ nguyên các bộ lọc ngày.
  5. **Đếm ngược TTL `5:00`:** Tính bằng `hold_expires_at` hiệu chỉnh `clockOffsetMs`; khi còn `< 60 giây`, đổi màu chữ đồng hồ sang `--color-danger-text`; khi chạm `00:00`, đóng chế độ `HOLD`, thông báo *"Hết thời gian giữ chỗ 5 phút"* và tự đồng bộ lại lưới lịch.
- **Trạng thái Loading / Empty / Error:**
  - **Loading:** Skeleton ma trận 4 hàng sân $\times$ 10 cột ô mờ.
  - **Empty:** Khi `is_closed = true` (cơ sở nghỉ ngày đó) hoặc không có sân `ACTIVE` -> hiển thị thông báo rõ và gợi ý chọn ngày khác trên thanh ngày.
  - **Error / Offline:** Khi Socket.IO ngắt kết nối -> chỉ báo góc trên chuyển sang vàng **`◌ Đang kết nối lại & đồng bộ...`**; nếu REST lỗi -> hiển thị banner lỗi + nút **"Tải lại lịch"**.

---

### Màn hình 3: Quản lý cơ sở, sân con, giờ mở cửa & bảng giá (`OWNER` — `/owner/venues/:venueId/manage`)

**API liên kết:** `GET/PATCH /owner/venues/{venueId}`, `GET/POST/PATCH/DELETE /owner/venues/{venueId}/courts`, `PUT /owner/venues/{venueId}/operating-hours`, `GET/PUT /owner/venues/{venueId}/price-rules`.

```text
+------------------------------------------------------------------------------------+
| [SportSlot Owner]   Cơ sở của tôi   Quản lý đơn đặt (3)             [Tài khoản]    |
+------------------------------------------------------------------------------------+
| <- Cơ sở của tôi / Sân Cầu Lông Bách Khoa Arena     Trạng thái: [ACTIVE - Đã duyệt]|
|                                                                                     |
| [Thông tin cơ sở]  [Sân con (6)]  [Giờ mở cửa (T2-CN)]  [* Bảng giá khung giờ *]   |
+------------------------------------------------------------------------------------+
| TAB 4: BẢNG GIÁ KHUNG GIỜ (Độ mịn 30 phút — Phủ kín 100% giờ mở cửa)                |
| Nhóm ngày: (•) Ngày thường (T2 - T6)    ( ) Cuối tuần (T7 - CN)                     |
| Phạm vi:   [Áp dụng chung toàn cơ sở v]                                             |
|                                                                                     |
| Thanh kiểm tra độ phủ giờ mở cửa (05:00 - 22:00):                                   |
| |============ NORMAL (80k/h) ============|===== PEAK (120k/h) =====|  [✓ Phủ 100%] |
| 05:00                                  17:00                     22:00              |
|                                                                                     |
| +----+----------+----------+-----------+---------------+--------------+-----------+ |
| | #  | Từ giờ   | Đến giờ  | Loại giá  | Giá / giờ VNĐ | Giá / 30p    | Thao tác  | |
| +----+----------+----------+-----------+---------------+--------------+-----------+ |
| | 1  | [05:00 v]| [17:00 v]| [Thường v]| [   80.000  ] | 40.000 VNĐ   | [Xoá]     | |
| | 2  | [17:00 v]| [22:00 v]| [Cao điểm]| [  120.000  ] | 60.000 VNĐ   | [Xoá]     | |
| +----+----------+----------+-----------+---------------+--------------+-----------+ |
|                                          [+ Thêm khung giá]      [Lưu bảng giá]     |
+------------------------------------------------------------------------------------+
```

- **Hành vi tương tác trên cả 4 Tab:**
  - **Tab 1 — Thông tin cơ sở:** Form chỉnh sửa địa chỉ, tiện ích (checklist), công tắc Toggle **`Tự động xác nhận đơn (auto_confirm)`** kèm giải thích rõ: *"Khi bật, đơn người chơi gửi sẽ chuyển thẳng sang `CONFIRMED` mà không cần chủ sân duyệt thủ công"*. Nếu `status = REJECTED`, hiển thị hộp cảnh báo đỏ nêu rõ `rejection_reason` từ Admin.
  - **Tab 2 — Sân con:** Bảng sân kèm dropdown đổi trạng thái `ACTIVE` / `MAINTENANCE` / `INACTIVE`. Nếu gặp `409 Conflict` (`BR-19` do sân còn đơn tương lai), hiện thông báo nêu rõ số đơn bị ảnh hưởng và liên kết thẳng tới `/owner/bookings?court_id=...`.
  - **Tab 3 — Giờ mở cửa:** 7 hàng T2–CN dùng dropdown chỉ liệt kê mốc 30 phút (`05:00`, `05:30`, ..., `23:30`) để triệt tiêu nhập sai định dạng, kèm nút **"Sao chép Thứ 2 cho T2–T6"**.
  - **Tab 4 — Bảng giá khung giờ:** Thanh **Timeline Coverage Bar** tính toán ngay tại client: nếu còn khoảng trống hoặc chồng lấn, tô đỏ đoạn bị hở/chồng và cảnh báo trước khi gửi `PUT /price-rules`; tự tính xem trước cột `Giá / 30p (= hourly_price / 2)`.
- **Trạng thái Loading / Empty / Error:**
  - **Loading:** Skeleton form/table theo từng tab.
  - **Empty:** Cơ sở mới tạo chưa có sân con hoặc bảng giá -> hiện checklist hướng dẫn 3 bước ("1. Thêm ít nhất 1 sân -> 2. Thiết lập giờ mở cửa -> 3. Cấu hình bảng giá") để cơ sở đủ điều kiện hiển thị sau khi Admin duyệt.
  - **Error:** Hiển thị lỗi validation `422` gắn trực tiếp dưới dòng khung giờ vi phạm.

---

### Màn hình 4: Trang Quản lý đơn đặt (`OWNER` — `/owner/bookings`)

**API liên kết:** `GET /owner/bookings`, `POST /bookings/{id}/confirm`, `POST /bookings/{id}/reject`, `POST /bookings/{id}/owner-cancel`, `POST /bookings/{id}/complete`, `POST /bookings/{id}/no-show`.

```text
+------------------------------------------------------------------------------------+
| QUẢN LÝ ĐƠN ĐẶT SÂN                                                                 |
| Cơ sở: [Tất cả cơ sở v]   Ngày chơi: [25/12/2026]   [Làm mới]                       |
|                                                                                     |
| [* Chờ xác nhận (3) *]  [Đã xác nhận (8)]  [Hoàn thành]  [Huỷ/Từ chối/Hết hạn] [NS] |
+------------------------------------------------------------------------------------+
| TAB 1: CHỜ XÁC NHẬN (Sắp xếp theo hạn duyệt gần nhất lên đầu)                       |
| +--------------------------------------------------------------------------------+ |
| | #SS-20261225-0042  ·  Sân 1  ·  25/12  ·  16:30 - 18:00 (1,5h)  ·  160.000 VNĐ | |
| | Khách: Nguyễn Văn An · 0912345678 · [Lịch sử No-show: 1 lần]                   | |
| | Ghi chú: "Nhờ chuẩn bị thêm 1 ống cầu"     ⏱ Còn hạn duyệt: 04:18 (Khẩn cấp!)  | |
| |                                                 [Từ chối...]   [Xác nhận đơn]  | |
| +--------------------------------------------------------------------------------+ |
|                                                                                     |
| TAB 2: ĐÃ XÁC NHẬN (Hiển thị nút thao tác theo đúng cửa sổ thời gian thực)          |
| +--------------------------------------------------------------------------------+ |
| | #SS-20261225-0038 · Sân 2 · 25/12 · 19:00-20:30 · 180.000 VNĐ · [Chưa tới giờ] | |
| | Khách: Trần Thị Bình · 0987654321 · Đã gắn kèo ghép                            | |
| |                                                         [Huỷ do sự cố...]      | |
| +--------------------------------------------------------------------------------+ |
| | #SS-20261225-0031 · Sân 1 · 25/12 · 17:00-18:30 · 180.000 VNĐ · [Đang/Đã chơi] | |
| | Khách: Lê Minh Cường · 0909111222 · Quá giờ bắt đầu 20 phút                    | |
| |                                   [Đánh dấu No-show]  [Đã thu tiền & Hoàn thành]| |
| +--------------------------------------------------------------------------------+ |
+------------------------------------------------------------------------------------+
| [MODAL HUỶ DO SỰ CỐ BẤT KHẢ KHÁNG — khi nhấn "Huỷ do sự cố..."]                    |
|   Xác nhận huỷ đơn #SS-20261225-0038 (Chủ sân huỷ sự cố)                            |
|   * Lưu ý: Không tính No-show cho người chơi. Kèo ghép gắn kèm sẽ tự động huỷ.     |
|   Lý do huỷ bắt buộc (>= 5 ký tự): [ Mất điện khu vực cơ sở...                 ]   |
|                                                   [Đóng]   [Xác nhận huỷ đơn]       |
+------------------------------------------------------------------------------------+
```

- **Hành vi tương tác & Ràng buộc giao diện khớp State Machine:**
  - **Tab `Chờ xác nhận`:** Mỗi card chạy bộ đếm ngược tới `confirm_expires_at` (chuyển màu cam/đỏ khi `< 5 phút`). Nút **"Từ chối"** mở modal yêu cầu `rejected_reason >= 5` ký tự.
  - **Tab `Đã xác nhận`:** Tự động bật/ẩn nút dựa trên đồng hồ server (`serverTime`):
    - Khi `now < play_start_at`: hiển thị **"Huỷ do sự cố..."** (`POST /owner-cancel`, bắt buộc nhập `cancel_reason >= 5` ký tự).
    - Khi `play_start_at <= now <= play_end_at + 24h`: hiển thị **"Đã thu tiền & Hoàn thành"** (`POST /complete` — modal xác nhận thu đủ `total_price` VNĐ, chuyển `payment_status = PAID_AT_VENUE`).
    - Khi `play_start_at + 15m <= now <= play_end_at + 24h`: bật nút **"Đánh dấu No-show"** (`POST /no-show`, modal xác nhận 2 bước cảnh báo trạng thái kết thúc không thể hoàn tác).
  - Nếu gặp `409 BOOKING_STATE_CHANGED` (khách vừa huỷ hoặc Worker vừa chuyển `EXPIRED`), hiện Toast giải thích rõ và tự động gọi lại `GET /owner/bookings`.
- **Trạng thái Loading / Empty / Error:**
  - **Loading:** 4 Skeleton Rows; nút đang gọi API chuyển sang spinner & disable chống double-click.
  - **Empty:** Thông điệp theo từng tab (VD: *"Tuyệt vời! Hiện không có đơn nào chờ xác nhận."*).
  - **Error:** Banner lỗi kèm nút tải lại.

---

### Màn hình 5: Ghép kèo — Danh sách kèo mở, Modal tạo kèo & Chủ kèo duyệt thành viên (`PLAYER` — `/matches` & `/my-matches`)

**API liên kết:** `GET /matches`, `GET /bookings/me?status=CONFIRMED&eligible_for_match=true`, `POST /matches`, `POST /matches/{matchId}/requests`, `GET /matches/{matchId}/requests`, `POST /matches/{matchId}/requests/{requestId}/approve`, `POST /matches/{matchId}/requests/{requestId}/reject`, `POST /matches/{matchId}/close`.

```text
+------------------------------------------------------------------------------------+
| GHÉP KÈO CẦU LÔNG                                               [+ Tạo kèo mới]    |
| Bộ lọc: [Quận/Huyện v]  [Ngày chơi]  [Trình độ: Tất cả v]       [Áp dụng]          |
+------------------------------------------------------------------------------------+
|  +------------------------------------------------------------------------------+  |
|  | [✓ Đã xác thực sân]  [OPEN]  Cần tuyển: 1 / 2 người   [████░░░░] Còn 1 chỗ   |  |
|  | Sân Cầu Lông Bách Khoa Arena — Sân 1 · Hai Bà Trưng                          |  |
|  | 25/12/2026 · 18:00 - 19:30 · Trình độ: Trung bình · Dự kiến: ~45.000đ/người  |  |
|  | Chủ kèo: Nguyễn Văn An · "Đánh đôi giao lưu vui vẻ, chia tiền sân + cầu"     |  |
|  |                                             [Xem chi tiết]   [Xin tham gia]  |  |
|  +------------------------------------------------------------------------------+  |
+------------------------------------------------------------------------------------+

[MODAL TẠO KÈO TỪ ĐƠN ĐÃ CONFIRMED — chỉ lấy đơn đủ điều kiện BR-14]
+------------------------------------------------------------------------------------+
| TẠO KÈO TÌM NGƯỜI CHƠI                                                         [X] |
| 1. Chọn đơn đặt sân đã xác nhận (CONFIRMED, còn >= 30 phút, chưa có kèo):          |
|    (•) #SS-20261225-0042 · Bách Khoa Arena (Sân 1) · 25/12 · 16:30 - 18:00         |
|    ( ) #SS-20261227-0055 · Định Công (Sân 2)       · 27/12 · 19:00 - 20:30         |
| 2. Số người cần tuyển (1-10): [ 2 ]    Trình độ: [Trung bình (INTERMEDIATE) v]     |
| 3. Chia phí dự kiến / người (VNĐ): [ 40.000 ]                                      |
| 4. Mô tả / ghi chú: [ Đánh đôi nam nữ, mang vợt và giày không để dấu...        ]   |
|                                                          [Huỷ]   [Đăng kèo ngay]   |
+------------------------------------------------------------------------------------+

[MÀN HÌNH CHỦ KÈO DUYỆT THÀNH VIÊN — /my-matches -> Chi tiết kèo (Host View)]
+------------------------------------------------------------------------------------+
| Kèo Sân 1 - Bách Khoa Arena · 25/12 · 16:30-18:00    [OPEN]  Đã duyệt: 1 / 2 người |
|                                                                  [Đóng kèo sớm]    |
| Thành viên đã duyệt (APPROVED — hiển thị SĐT liên hệ):                             |
|   • Phạm Minh Đức (Trung bình) · SĐT: 0911223344                                   |
|                                                                                     |
| Yêu cầu chờ duyệt (PENDING — 2 người):                                             |
| +--------------------------------------------------------------------------------+ |
| | Hoàng Gia Bảo · Trình độ: Trung bình · [No-show: 0 lần]                        | |
| | Lời nhắn: "Mình đánh đều tay, nhà gần Bách Khoa."    [Từ chối]  [Duyệt vào kèo]| |
| +--------------------------------------------------------------------------------+ |
| | Vũ Thanh Tùng · Trình độ: Khá        · [No-show: 2 lần]                        | |
| | Lời nhắn: "Cho mình xin 1 slot giao lưu."            [Từ chối]  [Duyệt vào kèo]| |
| +--------------------------------------------------------------------------------+ |
+------------------------------------------------------------------------------------+
```

- **Hành vi tương tác chính:**
  - **Trong Modal Tạo kèo:** Thông tin cơ sở, sân, ngày, khung giờ tự động điền ở trạng thái chỉ đọc (`read-only`) ngay khi chọn 1 đơn `CONFIRMED` từ `GET /bookings/me?status=CONFIRMED&eligible_for_match=true`.
  - **Khi Chủ kèo bấm `Duyệt vào kèo`:** Khóa tạm toàn bộ nút `Duyệt` trên màn hình trong lúc chờ response (`POST /approve`) để hạn chế nhấn đúp. Khi nhận kết quả `match.status === 'FULL'`, tự động cập nhật badge thành **`FULL (Đã đủ người)`**, di chuyển người được duyệt lên danh sách `APPROVED` (lộ SĐT liên hệ) và hiển thị thông báo các yêu cầu `PENDING` còn lại đã tự động đóng (*"Kèo đã đủ người"*).
  - Nếu gặp `409 MATCH_ALREADY_FULL` (trường hợp mở 2 tab duyệt song song), hiện Toast báo kèo đã đủ người và tải lại chi tiết kèo.
  - Khi kèo có `status === 'CANCELLED'` (do đơn đặt sân gốc bị huỷ), hiển thị banner đỏ nổi bật lý do huỷ (`cancelled_reason`) và vô hiệu hoá toàn bộ thao tác.
- **Trạng thái Loading / Empty / Error:**
  - **Loading:** Skeleton card cho danh sách kèo; spinner nhỏ bên trong modal khi tải danh sách đơn `CONFIRMED`.
  - **Empty (Modal tạo kèo):** Nếu người chơi chưa có đơn `CONFIRMED` hợp lệ -> hiển thị hộp hướng dẫn *"Bạn cần có một đơn đặt sân đã xác nhận (còn trước giờ chơi >= 30 phút) để tạo kèo"* kèm nút **"Đi đặt sân ngay"** (`/venues`).
  - **Error:** Hiển thị thông báo lỗi cụ thể (`DUPLICATE_JOIN_REQUEST`, `CANNOT_JOIN_OWN_MATCH`, `MATCH_ALREADY_FULL`).

---

### Màn hình 6: Trang Kiểm duyệt cơ sở chờ duyệt (`ADMIN` — `/admin/venues`)

**API liên kết:** `GET /admin/venues`, `POST /admin/venues/{venueId}/approve`, `POST /admin/venues/{venueId}/reject` *(và trang kế bên `/admin/users` gọi `GET /admin/users`, `PATCH /admin/users/{userId}/status`)*.

```text
+------------------------------------------------------------------------------------+
| [SportSlot Admin]   * Kiểm duyệt cơ sở (4) *    Quản lý tài khoản     [Admin]      |
+------------------------------------------------------------------------------------+
| KIỂM DUYỆT ĐĂNG KÝ CƠ SỞ                                                            |
| [* Chờ duyệt (4) *]   [Đang hoạt động (24)]   [Đã từ chối (2)]   [Tạm ngừng (0)]    |
| Tìm kiếm: [Nhập tên cơ sở hoặc chủ sân...]   Quận: [Tất cả v]                       |
+------------------------------------------------------------------------------------+
| +----------------------+-------------+----------+-----------+--------------------+ |
| | Tên cơ sở & Địa chỉ  | Chủ sân     | Số sân   | Bảng giá  | Hành động          | |
| +----------------------+-------------+----------+-----------+--------------------+ |
| | Sân Hoàng Cầu Club   | Lê Văn Hùng | 5 sân    | ✓ Hợp lệ  | [Xem] [Duyệt] [Từ] | |
| | Đống Đa, Hà Nội      | 0912000111  |          |           |                    | |
| +----------------------+-------------+----------+-----------+--------------------+ |
| | Sân Cầu Lông Mễ Trì  | Trần Mai A  | 0 sân    | ! Thiếu   | [Xem] [Duyệt] [Từ] | |
| | Nam Từ Liêm, Hà Nội  | 0988000222  |          |           |                    | |
| +----------------------+-------------+----------+-----------+--------------------+ |
+------------------------------------------------------------------------------------+
| [SLIDE-OVER DRAWER CHI TIẾT CƠ SỞ — khi bấm "Xem"]                                 |
|   Tên: Sân Hoàng Cầu Club · SĐT: 0912000111 · Tự xác nhận: Tắt                     |
|   Tiện ích: Gửi xe, Phòng tắm, Wifi · Giờ mở cửa: 05:00 - 22:00 (T2-CN)            |
|   Bảng giá: Thường 80.000đ/h · Cao điểm 120.000đ/h                                 |
|                                            [Từ chối (nhập lý do)]  [Phê duyệt]      |
+------------------------------------------------------------------------------------+
```

- **Hành vi tương tác chính:**
  - Hiển thị trực quan 2 cột kiểm tra sẵn sàng: `Số sân` và `Bảng giá` (`has_valid_pricing`), giúp Admin biết ngay cơ sở đã cấu hình đủ điều kiện hiển thị cho `PLAYER` (`BR-18`) hay chưa.
  - Bấm **"Phê duyệt"** -> hộp thoại xác nhận -> `POST /admin/venues/{venueId}/approve` -> chuyển cơ sở sang tab `Đang hoạt động` và cập nhật badge số lượng tức thì.
  - Bấm **"Từ chối"** -> mở Modal bắt buộc nhập `rejection_reason` ($\ge 5$ ký tự) -> `POST /admin/venues/{venueId}/reject`.
  - Trang quản trị tài khoản song hành (`/admin/users`) cung cấp bảng lọc `role` / `account_status`, hiển thị `no_show_count` và `restricted_until`, cho phép Admin bấm **Khoá / Mở khoá tài khoản** (`PATCH /admin/users/{userId}/status`).
- **Trạng thái Loading / Empty / Error:**
  - **Loading:** Skeleton bảng 5 hàng.
  - **Empty:** Tại tab `Chờ duyệt` -> *"Tất cả đăng ký cơ sở đã được xử lý."*
  - **Error:** Hiện Toast lỗi nếu cơ sở đã được duyệt/thay đổi trạng thái trước đó (`409 Conflict`) và tự động đồng bộ lại bảng.
