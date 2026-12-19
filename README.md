# SportSlot — Hệ thống Đặt sân Cầu lông Trực tuyến & Ghép kèo Thời gian thực

Dự án Nghiên cứu tốt nghiệp II (GR2) — Đại học Bách Khoa Hà Nội.

## Kiến trúc & Stack công nghệ đã chốt
- **Backend (`backend/`):** NestJS (TypeScript), Prisma ORM, PostgreSQL 16 (Single Source of Truth), Redis 7 *(tùy chọn bật/tắt qua `REDIS_ENABLED`)*, Socket.IO (`/schedule`), Swagger (`/api/docs`).
- **Frontend (`frontend/`):** React 18 (Vite, TypeScript), React Router v6, Axios, `socket.io-client`, **CSS thuần & CSS Modules (`.css`, không dùng Tailwind CSS)**.
- **Hạ tầng:** Hỗ trợ chạy linh hoạt cả bằng **Docker Compose** lẫn **chạy trực tiếp trên máy cá nhân** (chỉ cần Node.js + PostgreSQL).

## Tài liệu Thiết kế (`docs/`)

| Tài liệu | Nội dung chính |
| :--- | :--- |
| [docs/00-open-questions.md](./docs/00-open-questions.md) | 5 quyết định kỹ thuật & nghiệp vụ đã chốt (Slot 30p, TTL 5p/30p, NestJS + React CSS Modules + Socket.IO, Ghép kèo gắn đơn `CONFIRMED`, Huỷ sân 2h & Owner huỷ sự cố) |
| [docs/01-srs.md](./docs/01-srs.md) | Đặc tả Yêu cầu Phần mềm (Scope Matrix, 21 Business Rules, 4 Core Use Cases, 28 User Stories & AC, 14 NFR định lượng) |
| [docs/02-architecture-and-erd.md](./docs/02-architecture-and-erd.md) | Kiến trúc Modular Monolith, lựa chọn Prisma ORM, thiết kế 12 bảng PostgreSQL & mã SQL DDL chuẩn |
| [docs/03-state-machine-and-concurrency.md](./docs/03-state-machine-and-concurrency.md) | Máy trạng thái 8 bước (`T-01`–`T-13`), 15 chuyển đổi bị cấm, chống đặt trùng 2 lớp (`23505`), `SELECT FOR UPDATE` ghép kèo & Worker TTL `SKIP LOCKED` |
| [docs/04-realtime-events.md](./docs/04-realtime-events.md) | Giao thức Socket.IO (`/schedule`, phòng `venue:{venueId}:date:{YYYY-MM-DD}`, sự kiện `slot:updated`, chiến lược reconnect & refetch snapshot) |
| [docs/05-wireframes-and-ux-flows.md](./docs/05-wireframes-and-ux-flows.md) | Hệ thống CSS Variables (`tokens.css`), Sitemap React Router 4 nhóm quyền & Wireframe 6 màn hình lõi |
| [docs/api/openapi.yaml](./docs/api/openapi.yaml) | Hợp đồng REST API chuẩn OpenAPI 3.0.3 cho 9 chức năng lõi & nhóm mở rộng |
| Sơ đồ PlantUML (`docs/diagrams/`) | [use-case.puml](./docs/diagrams/use-case.puml) · [erd.puml](./docs/diagrams/erd.puml) · [booking-state-machine.puml](./docs/diagrams/booking-state-machine.puml) |

## Cấu trúc thư mục

```text
sportslot-booking/
├── backend/                 # Ứng dụng NestJS + Prisma + Socket.IO
│   ├── prisma/              # schema.prisma, migrations/ (Partial Unique Index) & seed.ts
│   └── src/
│       ├── common/          # Global ValidationPipe, AllExceptionsFilter, ErrorCodes
│       ├── config/          # ConfigModule + Joi validationSchema (có REDIS_ENABLED)
│       ├── infrastructure/  # PrismaModule, RedisModule (graceful fallback khi tắt Redis)
│       └── modules/         # health + 9 skeleton modules (auth, users, venues, courts,
│                            # pricing, bookings, matchmaking, realtime, admin)
├── frontend/                # Ứng dụng React (Vite, TypeScript) + CSS Modules
│   └── src/
│       ├── styles/          # reset.css, tokens.css (5 màu trạng thái slot), global.css
│       ├── lib/             # apiClient.ts (Axios), socketClient.ts (Socket.IO /schedule)
│       ├── components/      # Layout (Navbar/Footer), HealthBanner (up/disabled/down)
│       ├── pages/           # HomePage + PlaceholderPage theo Sitemap 4 vai trò
│       └── router/          # AppRouter + khung ProtectedRoute
├── docs/                    # Toàn bộ tài liệu đặc tả, sơ đồ PlantUML & OpenAPI
├── docker-compose.yml       # Môi trường dev đầy đủ 4 container
└── .env.example             # Mẫu biến môi trường gốc
```

---

## Hướng dẫn khởi chạy dự án (2 chế độ độc lập)

### Cách 1: Chạy nhanh bằng Docker Compose (Khuyên dùng)

Yêu cầu: Đã cài và bật **Docker Desktop**. `docker-compose.yml` tự động bật đầy đủ 4 container (`postgres`, `redis`, `backend`, `frontend`) và tự ghi đè `DATABASE_URL` (host `postgres`), `REDIS_HOST=redis`, `REDIS_ENABLED=true`.

```bash
docker compose up --build
```

> **Mẹo khi phát triển:** Nếu chỉ muốn chạy DB & Redis trong Docker rồi chạy code ở local cho nhanh, dùng `docker compose up -d postgres redis` và đặt `REDIS_ENABLED=true` trong `backend/.env`.

---

### Cách 2: Chạy trực tiếp trên máy (Không cần Docker & không bắt buộc Redis)

Yêu cầu: **Node.js >= 20** và **PostgreSQL 16** chạy cục bộ trên máy (cổng `5432`). Không cần cài Docker hay Redis vì hệ thống mặc định chạy ở chế độ **PostgreSQL-only** (`REDIS_ENABLED=false`).

1. **Tạo cơ sở dữ liệu trống trên PostgreSQL cục bộ** (ví dụ `sportslot_db`).
2. **Tạo tệp biến môi trường từ mẫu:**
   ```bash
   # PowerShell / Bash
   cp backend/.env.example backend/.env
   cp frontend/.env.example frontend/.env
   ```
   Mở `backend/.env` và cập nhật `DATABASE_URL` khớp user/mật khẩu PostgreSQL của máy bạn, giữ nguyên `REDIS_ENABLED=false`:
   ```env
   DATABASE_URL=postgresql://<user>:<password>@localhost:5432/sportslot_db?schema=public
   REDIS_ENABLED=false
   ```
3. **Cài đặt, chạy Migration/Seed và khởi động Backend (Terminal 1 — port `3000`):**
   ```bash
   cd backend
   npm install
   npm run db:migrate      # Áp dụng migration PostgreSQL (kèm Partial Unique Index) & sinh Prisma Client
   npm run db:seed         # Nạp dữ liệu mẫu idempotent (chạy lại nhiều lần không lỗi)
   npm run start:dev
   ```
   *(Khi cần xoá sạch & dựng lại toàn bộ schema + seed từ đầu, chạy `npm run db:reset`.)*
4. **Cài đặt và khởi động Frontend (Terminal 2 — port `5173`):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

---

## Tài khoản mẫu (Seed Data) & Dữ liệu kiểm thử Hà Nội

Sau khi chạy `npm run db:seed` trong `backend/`, hệ thống tạo sẵn dữ liệu mẫu (idempotent — chạy nhiều lần không trùng). Mật khẩu mặc định của tất cả tài khoản mẫu là **`SportSlot@123`** (mã hoá bằng `bcrypt`, cost = 10):

| Email | Mật khẩu | Vai trò | Mục đích kiểm thử |
| :--- | :--- | :---: | :--- |
| `admin@sportslot.vn` | `SportSlot@123` | `ADMIN` | Duyệt cơ sở `Thanh Xuân Center` (`PENDING_APPROVAL`), quản trị tài khoản |
| `owner1@sportslot.vn` | `SportSlot@123` | `OWNER` | Chủ **Cụm sân Bách Khoa Badminton** (`ACTIVE`, `auto_confirm = true`, 4 sân `05:30–22:30`) |
| `owner2@sportslot.vn` | `SportSlot@123` | `OWNER` | Chủ **Cụm sân Cầu Giấy Arena** (`ACTIVE`, `auto_confirm = false`, 3 sân `06:00–23:00`) & **Thanh Xuân Center** (`PENDING_APPROVAL`, 2 sân) |
| `player1@sportslot.vn` | `SportSlot@123` | `PLAYER` | Có sẵn 1 đơn `CONFIRMED` ngày mai (`16:30–18:00`, vắt ranh giới `17:00`) kèm 1 kèo `OPEN` thiếu 2 người + 1 đơn `COMPLETED` (`PAID_AT_VENUE`) ngày hôm qua |
| `player2@sportslot.vn` | `SportSlot@123` | `PLAYER` | Đã gửi 1 `match_request` (`PENDING`) xin vào kèo ngày mai của `player1` |
| `player3@sportslot.vn` | `SportSlot@123` | `PLAYER` | Có sẵn **2 bản ghi `no_show_records`** (`no_show_count = 2`) tại Cầu Giấy Arena để test hiển thị lịch sử No-show |
| `player4@sportslot.vn` | `SportSlot@123` | `PLAYER` | Người chơi mới (`BEGINNER`, `no_show_count = 0`) phục vụ test đặt sân & ghép kèo |

### Các lệnh quản trị CSDL (`backend/`)

```bash
cd backend
npm run db:migrate   # Chạy prisma migrate deploy && prisma generate (bảo toàn Partial Unique Index)
npm run db:seed      # Nạp dữ liệu mẫu idempotent
npm run db:reset     # Reset toàn bộ bảng, chạy lại migration và tự động seed lại
```

---

## Các đường dẫn kiểm chứng

- **Frontend:** `http://localhost:5173` — Thanh trạng thái ở đầu trang hiển thị trực tiếp tình trạng kết nối tới Backend, PostgreSQL (`UP`/`DOWN`) và Redis (`UP`/`DISABLED`/`DOWN`).
- **Backend Healthcheck:** `GET http://localhost:3000/api/v1/health`
  - Trả về **`200 OK`** (`status: "ok"`) khi PostgreSQL `up` và Redis là `up` (Docker) hoặc `disabled` (Local `REDIS_ENABLED=false`).
  - Trả về **`503 Service Unavailable`** (`status: "degraded"`) khi PostgreSQL `down`, hoặc khi `REDIS_ENABLED=true` nhưng không kết nối được Redis.
- **Swagger UI:** `http://localhost:3000/api/docs`

## Kiểm chứng build TypeScript

```bash
# Backend
cd backend && npx prisma generate && npm run build

# Frontend
cd frontend && npm run build
```
