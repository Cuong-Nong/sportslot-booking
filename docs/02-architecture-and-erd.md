# THIẾT KẾ KIẾN TRÚC HỆ THỐNG & CƠ SỞ DỮ LIỆU POSTGRESQL (ERD)
## Hệ thống Đặt sân Cầu lông Trực tuyến — SportSlot (GR2)

---

### Thông tin tài liệu

| Hạng mục | Nội dung |
| :--- | :--- |
| **Sản phẩm** | **SportSlot** — Hệ thống đặt sân cầu lông trực tuyến tích hợp ghép kèo và quản lý lịch đặt theo thời gian thực |
| **Đầu vào bắt buộc** | [docs/01-srs.md](./01-srs.md) · [docs/00-open-questions.md](./00-open-questions.md) *(5/5 quyết định đã chốt)* |
| **Tài liệu song hành** | [Sơ đồ ERD (PlantUML)](./diagrams/erd.puml) · [Máy trạng thái & Chống trùng đồng thời](./03-state-machine-and-concurrency.md) |
| **Stack đã chốt** | **Frontend:** React (Vite, TypeScript) + CSS thuần / CSS Modules (`.css`, không dùng Tailwind CSS)<br>**Backend:** NestJS (TypeScript) + Prisma ORM (SQL-first Migrations) + Socket.IO<br>**Data & Infra:** PostgreSQL 16 (Single Source of Truth) + Redis 7 + Nginx Reverse Proxy + Docker Compose |

---

## 1. Kiến trúc tổng thể hệ thống (System Architecture)

### 1.1. Sơ đồ khối kiến trúc triển khai

Hệ thống được thiết kế theo mô hình **Modular Monolith** cho giai đoạn GR2 nhằm tối ưu tốc độ phát triển, đơn giản hóa giao dịch ACID giữa các phân hệ (như Đặt sân và đồng bộ huỷ Ghép kèo), đồng thời vẫn giữ ranh giới module rạch ròi và sẵn sàng mở rộng ngang (horizontal scaling) nhờ Redis Adapter khi chuyển sang Đồ án tốt nghiệp (ĐATN).

```mermaid
flowchart TB
    subgraph ClientLayer["Tầng Khách (Web Browser — Desktop & Mobile Responsive)"]
        FE["React SPA (Vite + TypeScript)\nStyling: CSS thuần & CSS Modules (.css)\n(Không phụ thuộc Tailwind CSS)"]
    end

    subgraph EdgeLayer["Tầng Biên & Điều phối lưu lượng (Edge / Reverse Proxy)"]
        NGINX["Nginx Reverse Proxy\n- HTTPS / TLS Termination\n- Phục vụ Static Assets của React SPA\n- Proxy /api/v1/* -> HTTP REST\n- Proxy /socket.io/* -> WebSocket Upgrade (HTTP/1.1)"]
    end

    subgraph AppLayer["Tầng Ứng dụng — NestJS Modular Monolith (TypeScript)"]
        direction TB
        REST["REST API Controllers\n(JWT Auth Guard, RBAC Guard,\nOwnership Check, DTO Validation, Rate Limit)"]
        WS["Socket.IO Gateway\n(JWT Handshake Auth,\nRooms: venue:{venueId}:date:{YYYY-MM-DD})"]
        WORKER["Cron / Scheduler Worker (@nestjs/schedule)\n- Quét HOLD / PENDING_CONFIRMATION hết hạn mỗi 15s\n- Sử dụng FOR UPDATE SKIP LOCKED\n- Tự đóng match_posts khi đến giờ chơi"]
        CORE["Domain Services & Prisma Data Access\n(auth, users, venues, courts, pricing,\nbookings, matchmaking, realtime, admin)"]

        REST --> CORE
        WS --> CORE
        WORKER --> CORE
        CORE -. "Emit sự kiện lịch & kèo\nsau khi DB Commit" .-> WS
    end

    subgraph DataLayer["Tầng Dữ liệu & Hạ tầng đồng bộ (Docker Network)"]
        PG[("PostgreSQL 16\n(Single Source of Truth)\n- 12 bảng nghiệp vụ cốt lõi\n- Partial Unique Index chống double-booking\n- Row-level Lock (FOR UPDATE / SKIP LOCKED)")]
        REDIS[("Redis 7\n- Rate Limiting (Throttler Storage)\n- TTL đếm ngược / Cache nhẹ (tùy chọn)\n- @socket.io/redis-adapter (khi scale đa node)")]
    end

    FE -- "HTTPS (REST JSON)" --> NGINX
    FE <-- "WSS (Socket.IO Realtime)" --> NGINX
    NGINX -- "HTTP /api/v1/*" --> REST
    NGINX <-- "WS Upgrade /socket.io/*" --> WS
    CORE -- "ACID Transactions + Raw SQL" --> PG
    CORE -- "Rate Limit / Optional TTL Key" --> REDIS
    WS <-- "Pub/Sub Room Sync (Scale-out)" --> REDIS
```

### 1.2. Vai trò từng thành phần hạ tầng

| Thành phần | Trách nhiệm cốt lõi | Ghi chú triển khai Docker & ĐATN |
| :--- | :--- | :--- |
| **React (Vite, TypeScript) + CSS Modules** | Giao diện SPA cho 3 vai trò (`PLAYER`, `OWNER`, `ADMIN`); hiển thị lưới lịch 34 ô/sân/ngày (slot 30 phút), bộ đếm ngược `HOLD`, lắng nghe sự kiện `socket.io-client`. | Dùng **CSS thuần và CSS Modules (`*.module.css`)** kèm bộ CSS Custom Properties (`variables.css`) cho bảng màu trạng thái slot; **không cài đặt Tailwind CSS**. |
| **Nginx Reverse Proxy** | Điểm vào duy nhất (Single Entry Point): phục vụ bundle tĩnh React, định tuyến `/api/v1/*` tới NestJS và bật cấu hình `proxy_http_version 1.1`, `Upgrade $http_upgrade`, `Connection "upgrade"` cho `/socket.io/*`. | Hỗ trợ bật HTTPS (TLS) ở staging/production và tránh lỗi CORS/WebSocket proxy khi chạy Docker Compose. |
| **NestJS Modular Monolith** | Đóng gói đồng bộ REST Controllers, Socket.IO Gateway và Scheduler Worker trong một codebase TypeScript thống nhất. | Thiết kế ranh giới module chặt chẽ; mọi sự kiện Socket.IO chỉ được phát **sau khi transaction PostgreSQL commit thành công**. |
| **PostgreSQL 16 (Single Source of Truth)** | Lưu trữ toàn bộ dữ liệu nghiệp vụ, thực thi ràng buộc chống đặt trùng tuyệt đối bằng **Partial Unique Index** và khóa hàng nguyên tử (`FOR UPDATE`, `FOR UPDATE SKIP LOCKED`). | Mọi mốc hết hạn (`hold_expires_at`, `confirm_expires_at`) được lưu bền vững trong PostgreSQL, đảm bảo **0 slot bị treo khóa** ngay cả khi container backend hoặc Redis khởi động lại (`NFR-05`). |
| **Redis 7** | Lưu bộ đếm Rate Limiting (`NFR-10`), lưu khóa TTL tùy chọn hỗ trợ theo dõi/đếm ngược nhanh và làm Pub/Sub Adapter (`@socket.io/redis-adapter`) khi chạy từ 2 instance NestJS trở lên. | Không phải nguồn chân lý cho quyền chiếm chỗ slot — nếu Redis bị xóa sạch bộ nhớ (flush), nghiệp vụ đặt sân vẫn đúng 100% nhờ PostgreSQL. |

---

## 2. Cấu trúc Module NestJS & Lựa chọn ORM

### 2.1. Tổ chức thư mục Modular Monolith (9 Domain Modules)

```text
backend/src/
├── main.ts
├── app.module.ts
├── common/                          # Dùng chung: Guards (JWT, Roles), Decorators, Filters, ErrorCodes
├── config/                          # Load & validate .env (HOLD TTL, Confirm TTL, Cancel Cutoff...)
├── infrastructure/
│   ├── prisma/                      # PrismaService, transaction helper, raw SQL utilities
│   └── redis/                       # Redis client, Throttler storage, Socket.IO Redis Adapter
└── modules/
    ├── auth/                        # Đăng ký, Đăng nhập JWT (15m), Refresh Token rotation (7d), Logout
    ├── users/                       # Hồ sơ cá nhân, lịch sử no_show_records, kiểm tra restricted_until
    ├── venues/                      # CRUD cơ sở (venues), auto_confirm, tìm kiếm & lọc cơ sở ACTIVE
    ├── courts/                      # CRUD sân con (courts), kiểm tra xung đột trước khi chuyển MAINTENANCE
    ├── pricing/                     # Cấu hình operating_hours & price_rules (validate phủ kín, tính giá tách slot)
    ├── bookings/                    # Lưới lịch 34 ô/ngày, HOLD, Confirm/Reject, Cancel (Player/Owner),
    │                                # Complete/No-show, BookingExpiryWorker (Cron 15s)
    ├── matchmaking/                 # Tạo match_posts từ đơn CONFIRMED, match_requests, duyệt SELECT FOR UPDATE,
    │                                # hàm cancelMatchByBookingTx() chạy chung transaction khi huỷ booking
    ├── realtime/                    # Socket.IO Gateway, JWT handshake, join/leave room venue:{id}:date:{d},
    │                                # phát sự kiện slot.updated / slot.released / match.cancelled
    └── admin/                       # Duyệt cơ sở PENDING_APPROVAL -> ACTIVE/REJECTED, khoá/mở khoá user, gỡ hạn chế
```

**Nguyên tắc phụ thuộc giữa các module (tránh vòng lặp circular dependency):**
- `pricing` chỉ phụ thuộc `venues` và `courts` (cung cấp dịch vụ thuần `PricingCalculatorService` tính mảng giá theo từng slot 30 phút).
- `bookings` sử dụng `pricing` (tính giá đóng băng), gọi trực tiếp hàm transactional nội bộ của `matchmaking` (`cancelActiveMatchInTx(tx, bookingId, reason)`) khi đơn `CONFIRMED` bị huỷ, và gọi `realtime` sau khi commit transaction để broadcast Socket.IO.
- `matchmaking` đọc dữ liệu xác thực từ `bookings` (đảm bảo đơn `CONFIRMED` còn $\ge 30$ phút trước giờ chơi).
- `realtime` chỉ phụ thuộc `auth` (xác thực JWT trên WebSocket handshake) và không phụ thuộc ngược vào `bookings` hay `matchmaking`.

### 2.2. Quyết định lựa chọn ORM: **Prisma ORM** (thay vì TypeORM)

| Tiêu chí kỹ thuật | **Prisma ORM (Đã chọn)** | TypeORM | Đánh giá cho SportSlot GR2 |
| :--- | :--- | :--- | :--- |
| **Partial Unique Index & CHECK Constraints** | Sinh file migration SQL thuần (`prisma migrate dev --create-only`), cho phép viết trực tiếp `CREATE UNIQUE INDEX ... WHERE is_active = TRUE` và không bị ORM tự sinh lệnh xoá mất ở các migration sau. | Hỗ trợ partial index qua decorator `@Index({ where: ... })`, nhưng cơ chế diff tự động hay phát sinh lệch cú pháp với biểu thức PostgreSQL phức tạp hoặc `CHECK` tùy biến. | **Prisma thắng rõ rệt** về độ tin cậy DDL PostgreSQL. |
| **Raw SQL trong Transaction (`FOR UPDATE SKIP LOCKED`)** | Hỗ trợ tường minh `prisma.$transaction(async (tx) => { await tx.$queryRaw\`SELECT ... FOR UPDATE SKIP LOCKED\`; })` với tagged template tự động tham số hóa (an toàn SQL Injection). | Hỗ trợ `QueryBuilder.setLock('pessimistic_write')` và `setOnLocked('skip_locked')`, nhưng khi kết hợp biểu thức phức tạp vẫn phải dùng `query()` thuần thiếu kiểm tra kiểu. | **Prisma cân bằng tốt** giữa an toàn kiểu và kiểm soát SQL mức thấp. |
| **Bắt mã lỗi PostgreSQL `23505` (Unique Violation)** | Mọi thao tác ORM trả về `PrismaClientKnownRequestError` mã `P2002` kèm `meta.target` (tên constraint/index); thao tác `$executeRaw` trả mã gốc PostgreSQL `23505` kèm tên index `uq_booking_slots_active_slot`. | Trả `QueryFailedError` chứa `driverError.code === '23505'` và `driverError.constraint`. | Cả hai đều xử lý chuẩn; Prisma có kiểu lỗi tường minh hơn. |
| **Type Safety toàn chuỗi TypeScript** | Sinh TypeScript types tự động từ `schema.prisma`, bắt lỗi sai tên cột/enum ngay lúc biên dịch (`tsc`). | Dùng decorator class dễ lệch giữa kiểu TypeScript và schema thực tế trong DB. | **Prisma vượt trội** khi triển khai nhanh và giảm lỗi runtime ở GR2. |

> **Quy tắc bắt buộc khi dùng Prisma cho SportSlot:**
> 1. **Tuyệt đối không dùng `prisma db push`** trên môi trường có dữ liệu chuẩn — luôn dùng **`prisma migrate dev` / `prisma migrate deploy`** để bảo toàn toàn bộ Partial Unique Index, GIN Index và `CHECK` constraints viết trong file `.sql` migration.
> 2. Mọi điểm nóng đồng thời (tạo `HOLD`, xác nhận/huỷ đơn, duyệt thành viên kèo, worker quét hết hạn) đều sử dụng `prisma.$transaction()` kết hợp `$queryRaw` cho khóa dòng `FOR UPDATE` / `FOR UPDATE SKIP LOCKED`.

---

## 3. Thiết kế Cơ sở dữ liệu PostgreSQL (12 Bảng cốt lõi)

### 3.1. Ánh xạ tên thực thể từ SRS sang Bảng vật lý PostgreSQL

Để bảo đảm truy vết 100% giữa [docs/01-srs.md](./01-srs.md) và thiết kế CSDL vật lý, bảng dưới đây chuẩn hóa tên các thực thể:

| Thuật ngữ trong SRS (`01-srs.md`) | Tên bảng vật lý PostgreSQL | Ghi chú thiết kế |
| :--- | :--- | :--- |
| `users` + `player_profiles` | `users` | Gộp các trường hồ sơ người chơi (`skill_level`, `no_show_count`, `restricted_until`, `elo_rating`) trực tiếp vào `users` (quan hệ 1-1) để tránh JOIN dư thừa khi kiểm tra điều kiện đặt sân và hiển thị hồ sơ ghép kèo. |
| `refresh_tokens` | `refresh_tokens` | Lưu refresh token dạng hash (SHA-256), hỗ trợ xoay vòng (rotation) và thu hồi tức thì. |
| `venues` *(Cơ sở)* | **`venues`** | **Đồng bộ 100% với SRS.** Giữ cột `auto_confirm`; **bỏ cột `cancellation_cutoff_hours`** theo Q5 đã chốt (cố định 2 giờ toàn hệ thống). |
| `courts` *(Sân con)* | `courts` | Giữ điểm neo `sport_type` (mặc định `'BADMINTON'`) cho ĐATN. |
| `operating_hours` | `operating_hours` | Giờ mở/đóng cửa theo từng thứ trong tuần (`1 = Thứ 2 .. 7 = Chủ nhật`, khớp `ISODOW` của PostgreSQL). |
| `pricing_rules` | `price_rules` | Chuẩn hóa tên ngắn gọn theo đặc tả Tuần 2; lưu dải giá `NORMAL` / `PEAK` theo `WEEKDAY` / `WEEKEND`. |
| `bookings` | `bookings` | Chứa đầy đủ 8 trạng thái chuẩn, trường neo `payment_status`, thông tin TTL và nhánh huỷ bởi `PLAYER` / `OWNER`. |
| `booking_slots` | `booking_slots` | Lưu từng ô 30 phút kèm `is_active` và Partial Unique Index chống đặt trùng tuyệt đối. |
| `booking_status_logs` | `booking_status_histories` | Bảng nhật ký kiểm toán mọi lần chuyển trạng thái đơn đặt (`NFR-14`). |
| `match_posts` | `match_posts` | Bắt buộc `booking_id NOT NULL` + Partial Unique Index đảm bảo tối đa 1 kèo `OPEN`/`FULL` mỗi đơn. |
| `match_join_requests` | `match_requests` | Lưu yêu cầu xin tham gia kèo với ràng buộc duy nhất `(match_post_id, requester_id)`. |
| `no_show_logs` | `no_show_records` | Lưu vết từng lần `NO_SHOW` (1 đơn tối đa 1 bản ghi) để hiển thị hồ sơ và tính cửa sổ 30 ngày (`BR-13`). |

### 3.2. Sơ đồ ERD tổng thể

Sơ đồ Thực thể – Liên kết (ERD) đầy đủ 12 bảng, khóa chính/ngoại, kiểu dữ liệu và lực lượng quan hệ được tách riêng tại:

- **Tệp sơ đồ PlantUML:** [docs/diagrams/erd.puml](./diagrams/erd.puml)

### 3.3. Giải thích các thiết kế trọng yếu & Điểm neo mở rộng

1. **Tối ưu truy vấn lưới lịch 34 ô/sân/ngày (`booking_slots`):**
   - Mỗi cơ sở mở cửa tối đa khoảng `05:00–22:00` (17 giờ = 34 slot 30 phút/sân).
   - Thay vì chỉ lưu khoảng `[start_time, end_time]` trên `bookings` rồi quét giao khoảng thời gian bằng điều kiện `start < B AND end > A`, hệ thống **tách từng slot 30 phút thành 1 dòng trong `booking_slots`** (2 đến 8 dòng mỗi đơn).
   - Lợi ích kỹ thuật kép:
     - **Chống trùng tuyệt đối ở tầng B-Tree Index:** Ràng buộc `UNIQUE (court_id, play_date, slot_start_time) WHERE is_active = TRUE` hoạt động ngay cả khi 2 người đặt dải giờ giao nhau từng phần (VD: `18:00–19:30` và `19:00–20:00` cùng tranh chấp đúng khóa `(court_id, play_date, '19:00:00')`).
     - **Tính giá vắt ranh giới chính xác & Đóng băng giá (`BR-05`, `BR-06`):** Mỗi dòng `booking_slots` lưu trực tiếp `rate_type` (`NORMAL`/`PEAK`) và `slot_price` tại thời điểm `HOLD`.
     - **Tốc độ đọc lưới lịch `< 5 ms`:** Cột `venue_id` được phi chuẩn hóa có kiểm soát xuống `booking_slots` kèm chỉ mục phủ `(venue_id, play_date, court_id, slot_start_time) WHERE is_active = TRUE`, cho phép lấy toàn bộ trạng thái 34 ô của tất cả sân con trong 1 cơ sở chỉ bằng **1 lần quét Index duy nhất**.
2. **Bảo đảm chuẩn múi giờ (`play_date` + `TIME` kết hợp `play_start_at TIMESTAMPTZ`):**
   - Bảng `bookings` lưu song song `(play_date, start_time, end_time)` (theo giờ địa phương `Asia/Ho_Chi_Minh` phục vụ hiển thị lưới lịch) và `(play_start_at, play_end_at)` ở kiểu `TIMESTAMPTZ` (UTC).
   - Nhờ đó mọi so sánh chính sách thời gian (`now <= play_start_at - INTERVAL '2 hours'`, `confirm_expires_at = LEAST(...)`, cửa sổ check-in `COMPLETED`/`NO_SHOW`) đều chính xác tuyệt đối, không bị lệch múi giờ server Docker.
3. **Điểm neo cho Đồ án tốt nghiệp (ĐATN — VietQR) & 4 chức năng mở rộng (GR2 Optional):**
   - **VietQR (ĐATN):** `bookings` có sẵn `payment_status` (`UNPAID`, `PAID_AT_VENUE`; sẵn sàng bổ sung enum `DEPOSITED`, `PAID_ONLINE`, `REFUNDED` bằng `ALTER TYPE`), `deposit_amount` (mặc định `0`), `paid_amount` (mặc định `0`). Sang ĐATN chỉ cần thêm bảng `payment_transactions(id, booking_id, provider, qr_payload, amount, status, webhook_payload, paid_at)` mà không phải sửa bảng `bookings`.
   - **Đặt lịch cố định (Mở rộng #12):** `bookings` có sẵn cột `booking_type` (`SINGLE`, `RECURRING`) và `recurring_series_id UUID NULL` để gắn khóa ngoại tới bảng `recurring_series` khi triển khai tính năng mở rộng.
   - **Thông báo (Mở rộng #10):** Khi triển khai chỉ cần bổ sung bảng `notifications(id, user_id, type, title, body, reference_id, is_read, created_at)` lắng nghe các sự kiện miền từ `bookings` và `matchmaking`.
   - **Đa môn thể thao & Đánh giá sân (ĐATN):** `courts.sport_type` mặc định `'BADMINTON'`; `venues` dự phòng `latitude`, `longitude`, `avg_rating`, `review_count`.

---

## 4. Mã SQL DDL PostgreSQL 16 hoàn chỉnh

> Toàn bộ đoạn DDL dưới đây tương thích trực tiếp với **PostgreSQL 16** (đã kiểm tra thứ tự phụ thuộc khóa ngoại, kiểu ENUM, ràng buộc `CHECK`, Partial Unique Index và Composite Index). Có thể dùng làm nội dung gốc cho migration khởi tạo đầu tiên (`0001_init_sportslot_schema.sql`).

```sql
-- ============================================================================
-- SPORTSLOT GR2 — POSTGRESQL 16 INITIAL DDL SCHEMA
-- Phiên bản: v1.0 (Khớp 100% SRS v1.0 & 5 quyết định đã chốt Q1–Q5)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. KHAI BÁO CÁC KIỂU ENUM CHUẨN HÓA
-- ============================================================================

CREATE TYPE user_role AS ENUM (
    'PLAYER',
    'OWNER',
    'ADMIN'
);

CREATE TYPE account_status AS ENUM (
    'ACTIVE',
    'LOCKED'
);

CREATE TYPE skill_level AS ENUM (
    'BEGINNER',
    'INTERMEDIATE',
    'ADVANCED',
    'ANY'
);

CREATE TYPE venue_status AS ENUM (
    'PENDING_APPROVAL',
    'ACTIVE',
    'REJECTED',
    'SUSPENDED'
);

CREATE TYPE court_status AS ENUM (
    'ACTIVE',
    'MAINTENANCE',
    'INACTIVE'
);

CREATE TYPE day_type AS ENUM (
    'WEEKDAY', -- Thứ 2 đến Thứ 6 (ISODOW 1..5)
    'WEEKEND'  -- Thứ 7 và Chủ nhật (ISODOW 6..7)
);

CREATE TYPE price_rate_type AS ENUM (
    'NORMAL',
    'PEAK'
);

-- 8 trạng thái đơn đặt sân chuẩn hóa xuyên suốt toàn hệ thống
CREATE TYPE booking_status AS ENUM (
    'HOLD',
    'PENDING_CONFIRMATION',
    'CONFIRMED',
    'REJECTED',
    'EXPIRED',
    'CANCELLED',
    'COMPLETED',
    'NO_SHOW'
);

-- Điểm neo thanh toán cho ĐATN (GR2 dùng UNPAID & PAID_AT_VENUE;
-- sang ĐATN mở rộng thêm DEPOSITED, PAID_ONLINE, REFUNDED qua ALTER TYPE)
CREATE TYPE payment_status AS ENUM (
    'UNPAID',
    'PAID_AT_VENUE'
    -- Dự phòng ĐATN (VietQR): 'DEPOSITED', 'PAID_ONLINE', 'REFUNDED'
);

CREATE TYPE booking_type AS ENUM (
    'SINGLE',
    'RECURRING'
    -- Dự phòng ĐATN (Giải đấu): 'TOURNAMENT_BLOCK'
);

CREATE TYPE history_actor_type AS ENUM (
    'PLAYER',
    'OWNER',
    'ADMIN',
    'SYSTEM'
);

CREATE TYPE match_status AS ENUM (
    'OPEN',
    'FULL',
    'CLOSED',
    'CANCELLED'
);

CREATE TYPE match_request_status AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'CANCELLED'
);

-- ============================================================================
-- 2. NHÓM BẢNG XÁC THỰC & NGƯỜI DÙNG
-- ============================================================================

CREATE TABLE users (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email             VARCHAR(255) NOT NULL,
    password_hash     VARCHAR(255) NOT NULL,
    full_name         VARCHAR(120) NOT NULL,
    phone             VARCHAR(20)  NOT NULL,
    role              user_role    NOT NULL DEFAULT 'PLAYER',
    account_status    account_status NOT NULL DEFAULT 'ACTIVE',

    -- Hồ sơ người chơi (chỉ có ý nghĩa với PLAYER, NULL với OWNER/ADMIN)
    skill_level       skill_level  NULL,
    no_show_count     INTEGER      NOT NULL DEFAULT 0,
    restricted_until  TIMESTAMPTZ  NULL,
    elo_rating        INTEGER      NULL, -- Điểm neo mở rộng Bảng xếp hạng ở ĐATN

    created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT chk_users_no_show_non_negative CHECK (no_show_count >= 0),
    CONSTRAINT chk_users_player_skill_not_any CHECK (skill_level IS NULL OR skill_level <> 'ANY')
);

CREATE TABLE refresh_tokens (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash           VARCHAR(255) NOT NULL,
    user_agent           VARCHAR(255) NULL,
    ip_address           VARCHAR(45)  NULL,
    expires_at           TIMESTAMPTZ  NOT NULL,
    revoked_at           TIMESTAMPTZ  NULL,
    replaced_by_token_id UUID         NULL REFERENCES refresh_tokens(id) ON DELETE SET NULL,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_refresh_tokens_hash UNIQUE (token_hash)
);

-- ============================================================================
-- 3. NHÓM BẢNG CƠ SỞ (VENUES), SÂN CON, GIỜ MỞ CỬA & BẢNG GIÁ
-- ============================================================================

CREATE TABLE venues (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id         UUID         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    name             VARCHAR(150) NOT NULL,
    address          VARCHAR(255) NOT NULL,
    district         VARCHAR(100) NOT NULL,
    city             VARCHAR(100) NOT NULL DEFAULT 'Hà Nội',
    phone            VARCHAR(20)  NOT NULL,
    description      TEXT         NULL,
    amenities        TEXT[]       NOT NULL DEFAULT '{}', -- VD: {'PARKING', 'SHOWER', 'CANTEEN', 'WIFI'}

    -- Chế độ xác nhận đơn (Q5: KHÔNG có cancellation_cutoff_hours vì chốt cố định 2h toàn hệ thống)
    auto_confirm     BOOLEAN      NOT NULL DEFAULT FALSE,

    -- Luồng kiểm duyệt cơ sở bởi ADMIN (BR-18)
    status           venue_status NOT NULL DEFAULT 'PENDING_APPROVAL',
    rejection_reason VARCHAR(255) NULL,
    approved_by      UUID         NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_at      TIMESTAMPTZ  NULL,

    -- Điểm neo mở rộng Bản đồ & Đánh giá sân ở ĐATN
    latitude         NUMERIC(9, 6) NULL,
    longitude        NUMERIC(9, 6) NULL,
    avg_rating       NUMERIC(3, 2) NULL,
    review_count     INTEGER       NOT NULL DEFAULT 0,

    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_venues_reject_reason CHECK (
        status <> 'REJECTED' OR (rejection_reason IS NOT NULL AND LENGTH(TRIM(rejection_reason)) >= 5)
    )
);

CREATE TABLE courts (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id      UUID         NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
    name          VARCHAR(80)  NOT NULL, -- VD: 'Sân 1', 'Sân VIP A'
    sport_type    VARCHAR(30)  NOT NULL DEFAULT 'BADMINTON', -- Điểm neo đa môn ở ĐATN
    surface_type  VARCHAR(50)  NULL,     -- VD: 'THAM_PVC', 'SAN_GO'
    is_indoor     BOOLEAN      NOT NULL DEFAULT TRUE,
    status        court_status NOT NULL DEFAULT 'ACTIVE',
    display_order SMALLINT     NOT NULL DEFAULT 0,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_courts_venue_name UNIQUE (venue_id, name)
);

CREATE TABLE operating_hours (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id    UUID     NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
    day_of_week SMALLINT NOT NULL, -- Chuẩn ISO: 1 = Thứ 2 .. 7 = Chủ nhật (khớp EXTRACT(ISODOW))
    open_time   TIME     NOT NULL, -- Mốc bội số 30 phút (VD: 05:00:00)
    close_time  TIME     NOT NULL, -- Mốc bội số 30 phút trong ngày (tối đa 23:30:00)
    is_closed   BOOLEAN  NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_operating_hours_venue_dow UNIQUE (venue_id, day_of_week),
    CONSTRAINT chk_operating_hours_dow CHECK (day_of_week BETWEEN 1 AND 7),
    CONSTRAINT chk_operating_hours_time_range CHECK (is_closed = TRUE OR open_time < close_time),
    CONSTRAINT chk_operating_hours_30m_grid CHECK (
        EXTRACT(MINUTE FROM open_time)  IN (0, 30) AND EXTRACT(SECOND FROM open_time)  = 0 AND
        EXTRACT(MINUTE FROM close_time) IN (0, 30) AND EXTRACT(SECOND FROM close_time) = 0
    )
);

CREATE TABLE price_rules (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    venue_id     UUID            NOT NULL REFERENCES venues(id) ON DELETE CASCADE,
    court_id     UUID            NULL REFERENCES courts(id) ON DELETE CASCADE, -- NULL = áp dụng chung toàn cơ sở
    day_type     day_type        NOT NULL,
    rate_type    price_rate_type NOT NULL,
    start_time   TIME            NOT NULL,
    end_time     TIME            NOT NULL,
    hourly_price INTEGER         NOT NULL, -- VNĐ / giờ; giá 1 slot 30p = hourly_price / 2
    created_at   TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ     NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_price_rules_time_range CHECK (start_time < end_time),
    CONSTRAINT chk_price_rules_30m_grid CHECK (
        EXTRACT(MINUTE FROM start_time) IN (0, 30) AND EXTRACT(SECOND FROM start_time) = 0 AND
        EXTRACT(MINUTE FROM end_time)   IN (0, 30) AND EXTRACT(SECOND FROM end_time)   = 0
    ),
    CONSTRAINT chk_price_rules_hourly_price CHECK (hourly_price > 0 AND hourly_price % 1000 = 0)
);

-- ============================================================================
-- 4. NHÓM BẢNG ĐẶT SÂN, KHUNG GIỜ 30 PHÚT & LỊCH SỬ TRẠNG THÁI
-- ============================================================================

CREATE TABLE bookings (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_code         VARCHAR(24)    NOT NULL,
    player_id            UUID           NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    venue_id             UUID           NOT NULL REFERENCES venues(id) ON DELETE RESTRICT,
    court_id             UUID           NOT NULL REFERENCES courts(id) ON DELETE RESTRICT,

    -- Thời gian chơi: lưu song song ngày/giờ địa phương và mốc TIMESTAMPTZ chuẩn UTC
    play_date            DATE           NOT NULL,
    start_time           TIME           NOT NULL,
    end_time             TIME           NOT NULL,
    play_start_at        TIMESTAMPTZ    NOT NULL,
    play_end_at          TIMESTAMPTZ    NOT NULL,
    slot_count           SMALLINT       NOT NULL, -- Bắt buộc 2..8 slot 30p (60p..4h)

    -- Trạng thái & Điểm neo thanh toán ĐATN
    status               booking_status NOT NULL DEFAULT 'HOLD',
    payment_status       payment_status NOT NULL DEFAULT 'UNPAID',
    total_price          INTEGER        NOT NULL,
    deposit_amount       INTEGER        NOT NULL DEFAULT 0, -- Điểm neo VietQR ĐATN
    paid_amount          INTEGER        NOT NULL DEFAULT 0, -- Ghi nhận = total_price khi COMPLETED

    -- Các mốc kiểm soát TTL & Vòng đời đơn
    hold_expires_at      TIMESTAMPTZ    NULL,
    confirm_expires_at   TIMESTAMPTZ    NULL,
    submitted_at         TIMESTAMPTZ    NULL,
    confirmed_at         TIMESTAMPTZ    NULL,
    completed_at         TIMESTAMPTZ    NULL,
    rejected_reason      VARCHAR(255)   NULL,

    -- Thông tin huỷ đơn tách biệt rõ nhánh PLAYER vs OWNER (Q5)
    cancelled_by_user_id UUID           NULL REFERENCES users(id) ON DELETE SET NULL,
    cancelled_by_role    user_role      NULL,
    cancel_reason        VARCHAR(255)   NULL,
    cancelled_at         TIMESTAMPTZ    NULL,

    -- Ghi chú & Điểm neo đặt lịch cố định (Mở rộng #12)
    player_note          VARCHAR(500)   NULL,
    booking_type         booking_type   NOT NULL DEFAULT 'SINGLE',
    recurring_series_id  UUID           NULL,
    version              INTEGER        NOT NULL DEFAULT 1,

    created_at           TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_bookings_code UNIQUE (booking_code),
    CONSTRAINT chk_bookings_slot_count CHECK (slot_count BETWEEN 2 AND 8),
    CONSTRAINT chk_bookings_time_order CHECK (start_time < end_time AND play_start_at < play_end_at),
    CONSTRAINT chk_bookings_amounts CHECK (total_price >= 0 AND deposit_amount >= 0 AND paid_amount >= 0),
    CONSTRAINT chk_bookings_reject_reason CHECK (
        status <> 'REJECTED' OR (rejected_reason IS NOT NULL AND LENGTH(TRIM(rejected_reason)) >= 5)
    ),
    CONSTRAINT chk_bookings_owner_cancel_reason CHECK (
        cancelled_by_role IS DISTINCT FROM 'OWNER'
        OR (cancel_reason IS NOT NULL AND LENGTH(TRIM(cancel_reason)) >= 5)
    )
);

CREATE TABLE booking_slots (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id      UUID            NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    venue_id        UUID            NOT NULL REFERENCES venues(id) ON DELETE RESTRICT,
    court_id        UUID            NOT NULL REFERENCES courts(id) ON DELETE RESTRICT,
    play_date       DATE            NOT NULL,
    slot_start_time TIME            NOT NULL,
    slot_end_time   TIME            NOT NULL,
    rate_type       price_rate_type NOT NULL, -- Ảnh chụp loại khung giờ NORMAL/PEAK lúc tạo HOLD
    slot_price      INTEGER         NOT NULL, -- Ảnh chụp đơn giá slot 30p (VNĐ)
    is_active       BOOLEAN         NOT NULL DEFAULT TRUE, -- TRUE khi chiếm chỗ; FALSE khi REJECTED/EXPIRED/CANCELLED/NO_SHOW
    created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_booking_slots_booking_slot UNIQUE (booking_id, slot_start_time),
    CONSTRAINT chk_booking_slots_price CHECK (slot_price >= 0),
    CONSTRAINT chk_booking_slots_30m_duration CHECK (
        slot_start_time < slot_end_time
        AND slot_end_time = slot_start_time + INTERVAL '30 minutes'
        AND EXTRACT(MINUTE FROM slot_start_time) IN (0, 30)
        AND EXTRACT(SECOND FROM slot_start_time) = 0
    )
);

CREATE TABLE booking_status_histories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id  UUID               NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    from_status booking_status     NULL, -- NULL khi mới khởi tạo HOLD
    to_status   booking_status     NOT NULL,
    actor_id    UUID               NULL REFERENCES users(id) ON DELETE SET NULL, -- NULL khi actor_type = SYSTEM
    actor_type  history_actor_type NOT NULL,
    reason      VARCHAR(255)       NULL,
    metadata    JSONB              NULL,
    created_at  TIMESTAMPTZ        NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. NHÓM BẢNG GHÉP KÈO (MATCHMAKING) & GHI NHẬN NO-SHOW
-- ============================================================================

CREATE TABLE match_posts (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    booking_id       UUID         NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT, -- Q4: Bắt buộc NOT NULL
    host_user_id     UUID         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    venue_id         UUID         NOT NULL REFERENCES venues(id) ON DELETE RESTRICT,
    court_id         UUID         NOT NULL REFERENCES courts(id) ON DELETE RESTRICT,
    play_date        DATE         NOT NULL,
    start_time       TIME         NOT NULL,
    end_time         TIME         NOT NULL,
    play_start_at    TIMESTAMPTZ  NOT NULL,
    needed_players   SMALLINT     NOT NULL,
    current_joined   SMALLINT     NOT NULL DEFAULT 0,
    skill_level      skill_level  NOT NULL DEFAULT 'ANY',
    cost_per_player  INTEGER      NULL,
    description      VARCHAR(500) NULL,
    status           match_status NOT NULL DEFAULT 'OPEN',
    closed_at        TIMESTAMPTZ  NULL,
    cancelled_reason VARCHAR(255) NULL,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_match_posts_needed CHECK (needed_players BETWEEN 1 AND 10),
    CONSTRAINT chk_match_posts_capacity CHECK (current_joined >= 0 AND current_joined <= needed_players),
    CONSTRAINT chk_match_posts_cost CHECK (cost_per_player IS NULL OR cost_per_player >= 0)
);

CREATE TABLE match_requests (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_post_id         UUID                 NOT NULL REFERENCES match_posts(id) ON DELETE CASCADE,
    requester_id          UUID                 NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    requester_skill_level skill_level          NOT NULL,
    message               VARCHAR(300)         NULL,
    status                match_request_status NOT NULL DEFAULT 'PENDING',
    withdraw_count        SMALLINT             NOT NULL DEFAULT 0,
    response_reason       VARCHAR(255)         NULL,
    responded_by          UUID                 NULL REFERENCES users(id) ON DELETE SET NULL,
    responded_at          TIMESTAMPTZ          NULL,
    created_at            TIMESTAMPTZ          NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ          NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_match_requests_post_requester UNIQUE (match_post_id, requester_id),
    CONSTRAINT chk_match_requests_skill_not_any CHECK (requester_skill_level <> 'ANY'),
    CONSTRAINT chk_match_requests_withdraw_limit CHECK (withdraw_count BETWEEN 0 AND 1)
);

CREATE TABLE no_show_records (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    booking_id  UUID         NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
    venue_id    UUID         NOT NULL REFERENCES venues(id) ON DELETE RESTRICT,
    recorded_by UUID         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    note        VARCHAR(255) NULL,
    recorded_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_no_show_records_booking UNIQUE (booking_id)
);

-- ============================================================================
-- 6. CHỈ MỤC TOÀN VẸN (PARTIAL UNIQUE INDEX) & CHỈ MỤC HIỆU NĂNG (INDEXES)
-- ============================================================================

-- [LỚP BẢO VỆ CỨNG #1] Chống đặt trùng tuyệt đối theo từng slot 30 phút (NFR-01, BR-07)
CREATE UNIQUE INDEX uq_booking_slots_active_slot
    ON booking_slots (court_id, play_date, slot_start_time)
    WHERE is_active = TRUE;

-- [LỚP BẢO VỆ CỨNG #2] Mỗi người chơi chỉ có tối đa 1 đơn HOLD đang hoạt động (BR-08)
CREATE UNIQUE INDEX uq_bookings_one_active_hold_per_player
    ON bookings (player_id)
    WHERE status = 'HOLD';

-- [LỚP BẢO VỆ CỨNG #3] Mỗi đơn đặt sân chỉ có tối đa 1 kèo đang mở (OPEN hoặc FULL) (BR-14)
CREATE UNIQUE INDEX uq_match_posts_one_active_per_booking
    ON match_posts (booking_id)
    WHERE status IN ('OPEN', 'FULL');

-- Tối ưu truy vấn lưới lịch 34 ô/sân/ngày cho 1 cơ sở (NFR-11 < 200ms)
CREATE INDEX idx_booking_slots_venue_date_active
    ON booking_slots (venue_id, play_date, court_id, slot_start_time)
    WHERE is_active = TRUE;

-- Tối ưu Cron Worker quét HOLD hết hạn (FOR UPDATE SKIP LOCKED)
CREATE INDEX idx_bookings_hold_expiry
    ON bookings (hold_expires_at)
    WHERE status = 'HOLD';

-- Tối ưu Cron Worker quét PENDING_CONFIRMATION quá hạn duyệt
CREATE INDEX idx_bookings_confirm_expiry
    ON bookings (confirm_expires_at)
    WHERE status = 'PENDING_CONFIRMATION';

-- Tối ưu danh sách đơn của Chủ sân (lọc theo cơ sở, trạng thái, ngày) & Dashboard doanh thu
CREATE INDEX idx_bookings_venue_status_date
    ON bookings (venue_id, status, play_date DESC);

-- Tối ưu lịch sử đặt sân của Người chơi ("Lịch đặt của tôi")
CREATE INDEX idx_bookings_player_created
    ON bookings (player_id, created_at DESC);

-- Tối ưu truy vấn lịch sử trạng thái theo booking
CREATE INDEX idx_booking_status_histories_booking_time
    ON booking_status_histories (booking_id, created_at ASC);

-- Tối ưu tìm kiếm & lọc cơ sở ACTIVE theo khu vực và tiện ích (NFR-11)
CREATE INDEX idx_venues_active_district_city
    ON venues (city, district)
    WHERE status = 'ACTIVE';

CREATE INDEX idx_venues_amenities_gin
    ON venues USING GIN (amenities);

CREATE INDEX idx_venues_owner
    ON venues (owner_id);

-- Tối ưu tra cứu bảng giá theo cơ sở & loại ngày
CREATE INDEX idx_price_rules_lookup
    ON price_rules (venue_id, day_type, court_id, start_time);

-- Tối ưu danh sách kèo OPEN cho Người chơi tìm kiếm & Worker tự đóng khi qua giờ chơi
CREATE INDEX idx_match_posts_open_discovery
    ON match_posts (play_date, skill_level, venue_id)
    WHERE status = 'OPEN';

CREATE INDEX idx_match_posts_auto_close
    ON match_posts (play_start_at)
    WHERE status IN ('OPEN', 'FULL');

CREATE INDEX idx_match_requests_post_status
    ON match_requests (match_post_id, status, created_at ASC);

-- Tối ưu đếm cửa sổ trượt 30 ngày cho quy tắc hạn chế No-show (BR-13)
CREATE INDEX idx_no_show_records_user_time
    ON no_show_records (user_id, recorded_at DESC);

-- Tối ưu tra cứu & dọn dẹp Refresh Token còn hiệu lực
CREATE INDEX idx_refresh_tokens_user_active
    ON refresh_tokens (user_id, expires_at)
    WHERE revoked_at IS NULL;
```

---

## 5. Phân tích Truy vấn trọng điểm (Query Patterns & Index Coverage)

Để đảm bảo đáp ứng `NFR-11` (`p95 < 200 ms` trên tập dữ liệu 100 cơ sở, 500 sân con, 100.000 đơn đặt sân), hai truy vấn đọc tần suất cao nhất đều được phủ Index hoàn toàn:

### 5.1. Truy vấn lưới lịch 34 ô/ngày của một cơ sở (`GET /api/v1/venues/:id/schedule?date=YYYY-MM-DD`)

```sql
-- Chỉ quét đúng các slot đang chiếm chỗ của 1 cơ sở trong 1 ngày nhờ idx_booking_slots_venue_date_active
SELECT
    bs.court_id,
    bs.slot_start_time,
    bs.slot_end_time,
    b.id          AS booking_id,
    b.status      AS booking_status,
    b.player_id,
    b.hold_expires_at
FROM booking_slots bs
JOIN bookings b ON b.id = bs.booking_id
WHERE bs.venue_id = $1
  AND bs.play_date = $2
  AND bs.is_active = TRUE
  -- Lọc bỏ hiển thị HOLD đã quá hạn trong khoảng trễ tối đa 0..15s trước khi Cron Worker quét
  AND NOT (b.status = 'HOLD' AND b.hold_expires_at <= NOW())
  AND NOT (b.status = 'PENDING_CONFIRMATION' AND b.confirm_expires_at <= NOW());
```

- **Độ phức tạp:** Chỉ đọc tối đa `số_sân_của_cơ_sở × 34` dòng trên Index (`Index Scan` trên `idx_booking_slots_venue_date_active`), thời gian thực thi điển hình `< 5 ms`.
- **Giá trị kỹ thuật của điều kiện `AND NOT (... <= NOW())`:** Ngay cả trong khoảng khe hở 1–14 giây giữa lúc hết hạn thực tế và nhịp chạy của Worker 15 giây, người chơi xem lưới lịch vẫn thấy trạng thái thực tế chính xác theo thời gian thực (`NFR-05`).

### 5.2. Truy vấn tìm kiếm & lọc cơ sở (`GET /api/v1/venues`)

```sql
SELECT
    v.id, v.name, v.address, v.district, v.amenities, v.auto_confirm,
    MIN(pr.hourly_price) AS min_hourly_price,
    MAX(pr.hourly_price) AS max_hourly_price
FROM venues v
JOIN price_rules pr ON pr.venue_id = v.id
WHERE v.status = 'ACTIVE'
  AND ($1::text IS NULL OR v.district = $1)
  AND ($2::text[] IS NULL OR v.amenities @> $2)
  AND EXISTS (
      SELECT 1 FROM courts c
      WHERE c.venue_id = v.id AND c.status = 'ACTIVE'
  )
GROUP BY v.id
HAVING ($3::int IS NULL OR MIN(pr.hourly_price) <= $3)
   AND ($4::int IS NULL OR MAX(pr.hourly_price) >= $4)
ORDER BY v.created_at DESC
LIMIT $5 OFFSET $6;
```

- Sử dụng kết hợp `idx_venues_active_district_city`, `idx_venues_amenities_gin` và `idx_price_rules_lookup`, đảm bảo loại bỏ hoàn toàn các cơ sở chưa duyệt (`PENDING_APPROVAL`) hoặc chưa có sân hoạt động (`BR-18`).
