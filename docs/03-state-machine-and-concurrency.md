# THIẾT KẾ MÁY TRẠNG THÁI, CHỐNG ĐẶT TRÙNG ĐỒNG THỜI & CƠ CHẾ TTL
## Hệ thống Đặt sân Cầu lông Trực tuyến — SportSlot (GR2)

---

### Thông tin tài liệu

| Hạng mục | Nội dung |
| :--- | :--- |
| **Sản phẩm** | **SportSlot** |
| **Tài liệu liên quan** | [docs/01-srs.md](./01-srs.md) · [docs/02-architecture-and-erd.md](./02-architecture-and-erd.md) · [Sơ đồ State Machine (PlantUML)](./diagrams/booking-state-machine.puml) |
| **Phạm vi kỹ thuật** | Vòng đời 8 trạng thái `bookings`, kiểm soát tranh chấp đồng thời (100 VUs k6), chống duyệt vượt sĩ số ghép kèo (`SELECT ... FOR UPDATE`), và Worker dọn dẹp TTL (`FOR UPDATE SKIP LOCKED`) |

---

## 1. Máy trạng thái Đơn đặt sân (`Booking State Machine`)

### 1.1. Sơ đồ trạng thái & Phân loại 8 trạng thái chuẩn

Sơ đồ Máy trạng thái đầy đủ 8 trạng thái chuẩn (`HOLD`, `PENDING_CONFIRMATION`, `CONFIRMED`, `REJECTED`, `EXPIRED`, `CANCELLED`, `COMPLETED`, `NO_SHOW`) được định nghĩa tại:

- **Tệp sơ đồ PlantUML:** [docs/diagrams/booking-state-machine.puml](./diagrams/booking-state-machine.puml)

Phân loại theo tính chất chiếm chỗ trên bảng `booking_slots`:
- **Nhóm đang chiếm chỗ (`booking_slots.is_active = TRUE`):** `HOLD`, `PENDING_CONFIRMATION`, `CONFIRMED`, `COMPLETED` *(lịch sử hoàn tất)*.
- **Nhóm đã giải phóng slot (`booking_slots.is_active = FALSE`):** `REJECTED`, `EXPIRED`, `CANCELLED`, `NO_SHOW`.
- **5 Trạng thái kết thúc bất biến (Terminal States — cấm mọi chuyển đổi tiếp theo):** `REJECTED`, `EXPIRED`, `CANCELLED`, `COMPLETED`, `NO_SHOW`.

---

### 1.2. Ma trận chuyển trạng thái hợp lệ (Valid State Transitions)

Mọi thao tác chuyển trạng thái bắt buộc chạy trong **PostgreSQL Transaction**, khóa dòng bản ghi bằng `SELECT ... FROM bookings WHERE id = $1 FOR UPDATE`, kiểm tra Guard trước khi cập nhật, ghi 1 dòng vào `booking_status_histories` và **chỉ phát sự kiện Socket.IO sau khi `COMMIT` thành công**.

| Mã | Từ trạng thái | Sang trạng thái | Tác nhân (`Actor`) | Điều kiện bảo vệ (`Guard`) | Hiệu ứng trong DB Transaction (`In-Tx Side Effects`) | Hiệu ứng sau Commit (`Post-Commit`) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- |
| `T-01` | `[*]` *(Khởi tạo)* | `HOLD` | `PLAYER` | - Cơ sở & sân con `ACTIVE`<br>- 2..8 slot 30p liền kề trong `operating_hours`<br>- `play_start_at >= now + 15m`, `play_date <= today + 14d`<br>- Không bị hạn chế (`restricted_until IS NULL OR now >= restricted_until`)<br>- Chưa có đơn `HOLD` active (`BR-08`) | - Tính & đóng băng `slot_price`, `total_price`<br>- Insert `bookings` (`HOLD`, `payment_status = UNPAID`, `hold_expires_at = now + HOLD_TTL`)<br>- Insert $k$ dòng `booking_slots` (`is_active = true`) theo `slot_start_time ASC`<br>- Insert `booking_status_histories` (`from = NULL`, `to = HOLD`) | - (Tuỳ chọn) Đặt Redis TTL helper key<br>- Emit Socket.IO `slot.updated` (`HOLD`) tới phòng `venue:{id}:date:{d}` |
| `T-02` | `HOLD` | `PENDING_CONFIRMATION` | `PLAYER` | - `booking.player_id == user.id`<br>- `now < hold_expires_at`<br>- `venue.auto_confirm == false` | - Cập nhật `status = PENDING_CONFIRMATION`, `submitted_at = now`<br>- Tính `confirm_expires_at = LEAST(now + OWNER_CONFIRM_TTL, play_start_at - 15m)`<br>- Giữ `booking_slots.is_active = true`<br>- Insert `booking_status_histories` | - Xoá Redis HOLD key (nếu có)<br>- Emit Socket.IO `slot.updated` (`PENDING_CONFIRMATION`) |
| `T-03` | `HOLD` | `CONFIRMED` | `PLAYER` *(Auto-confirm)* | - `booking.player_id == user.id`<br>- `now < hold_expires_at`<br>- `venue.auto_confirm == true` | - Cập nhật `status = CONFIRMED`, `submitted_at = now`, `confirmed_at = now`<br>- Giữ `booking_slots.is_active = true`<br>- Insert `booking_status_histories` (`metadata: { autoConfirm: true }`) | - Xoá Redis HOLD key<br>- Emit Socket.IO `slot.updated` (`CONFIRMED`) |
| `T-04` | `HOLD` | `CANCELLED` | `PLAYER` | - `booking.player_id == user.id`<br>- `now < hold_expires_at` | - Cập nhật `status = CANCELLED`, `cancelled_by_user_id = user.id`, `cancelled_by_role = PLAYER`, `cancelled_at = now`<br>- Đặt `booking_slots.is_active = false`<br>- Insert `booking_status_histories` | - Xoá Redis HOLD key<br>- Emit Socket.IO `slot.released` |
| `T-05` | `HOLD` | `EXPIRED` | `SYSTEM` *(Worker / Lazy)* | - `now >= hold_expires_at` | - Cập nhật `status = EXPIRED`<br>- Đặt `booking_slots.is_active = false`<br>- Insert `booking_status_histories` (`actor_type = SYSTEM`, `reason = 'Hết hạn giữ chỗ tạm HOLD'`) | - Emit Socket.IO `slot.released` |
| `T-06` | `PENDING_CONFIRMATION` | `CONFIRMED` | `OWNER` | - `venue.owner_id == user.id`<br>- `now < confirm_expires_at` | - Cập nhật `status = CONFIRMED`, `confirmed_at = now`<br>- Giữ `booking_slots.is_active = true`<br>- Insert `booking_status_histories` | - Emit Socket.IO `slot.updated` (`CONFIRMED`)<br>- (Mở rộng #10) Thông báo cho `PLAYER` |
| `T-07` | `PENDING_CONFIRMATION` | `REJECTED` | `OWNER` | - `venue.owner_id == user.id`<br>- `now < confirm_expires_at`<br>- `TRIM(rejected_reason)` dài $\ge 5$ ký tự | - Cập nhật `status = REJECTED`, `rejected_reason`<br>- Đặt `booking_slots.is_active = false`<br>- Insert `booking_status_histories` | - Emit Socket.IO `slot.released`<br>- (Mở rộng #10) Thông báo lý do từ chối cho `PLAYER` |
| `T-08` | `PENDING_CONFIRMATION` | `CANCELLED` | `PLAYER` | - `booking.player_id == user.id`<br>- `now < confirm_expires_at` | - Cập nhật `status = CANCELLED`, `cancelled_by_user_id = user.id`, `cancelled_by_role = PLAYER`, `cancelled_at = now`<br>- Đặt `booking_slots.is_active = false`<br>- Insert `booking_status_histories` | - Emit Socket.IO `slot.released` |
| `T-09` | `PENDING_CONFIRMATION` | `EXPIRED` | `SYSTEM` *(Worker / Lazy)* | - `now >= confirm_expires_at` | - Cập nhật `status = EXPIRED`<br>- Đặt `booking_slots.is_active = false`<br>- Insert `booking_status_histories` (`actor_type = SYSTEM`, `reason = 'Quá thời hạn chủ sân xác nhận'`) | - Emit Socket.IO `slot.released`<br>- (Mở rộng #10) Thông báo cho `PLAYER` |
| **`T-10`** | **`CONFIRMED`** | **`CANCELLED`** *(Nhánh Người chơi)* | **`PLAYER`** | - `booking.player_id == user.id`<br>- **`now <= play_start_at - 2 hours`** (`BOOKING_CANCEL_CUTOFF_HOURS`, cố định toàn hệ thống) | - Cập nhật `status = CANCELLED`, `cancelled_by_user_id = user.id`, `cancelled_by_role = PLAYER`, `cancel_reason` (tùy chọn), `cancelled_at = now`<br>- Đặt **`booking_slots.is_active = false`**<br>- **Đồng bộ kèo:** nếu tồn tại `match_posts` trạng thái `OPEN`/`FULL` gắn `booking_id` -> chuyển `match_posts.status = CANCELLED` & chuyển toàn bộ `match_requests` (`PENDING`/`APPROVED`) sang `CANCELLED`<br>- Insert `booking_status_histories` | - Emit Socket.IO `slot.released`<br>- Nếu có kèo bị huỷ: Emit `match.cancelled` + thông báo thành viên kèo (`UC-20`) |
| **`T-11`** | **`CONFIRMED`** | **`CANCELLED`** *(Nhánh Chủ sân — Sự cố bất khả kháng)* | **`OWNER`** | - `venue.owner_id == user.id`<br>- **`now < play_start_at`**<br>- **`cancel_reason` bắt buộc không rỗng** ($\ge 5$ ký tự) | - Cập nhật `status = CANCELLED`, `cancelled_by_user_id = user.id`, `cancelled_by_role = OWNER`, `cancel_reason`, `cancelled_at = now`<br>- Đặt **`booking_slots.is_active = false`**<br>- **TUYỆT ĐỐI KHÔNG tạo `no_show_records` và KHÔNG tăng `users.no_show_count`**<br>- **Đồng bộ kèo:** tự động huỷ `match_posts` (`OPEN`/`FULL` -> `CANCELLED`) & toàn bộ `match_requests` gắn kèm<br>- Insert `booking_status_histories` (`actor_type = OWNER`) | - Emit Socket.IO `slot.released`<br>- Nếu có kèo bị huỷ: Emit `match.cancelled`<br>- Thông báo khẩn cho `PLAYER` (và thành viên kèo nếu bật `UC-20`) |
| `T-12` | `CONFIRMED` | `COMPLETED` | `OWNER` | - `venue.owner_id == user.id`<br>- `play_start_at <= now <= play_end_at + 24 hours` | - Cập nhật `status = COMPLETED`, **`payment_status = PAID_AT_VENUE`**, `paid_amount = total_price`, `completed_at = now`<br>- Giữ `booking_slots.is_active = true` (lưu lịch sử lấp đầy)<br>- Insert `booking_status_histories` | - Không cần nhả slot (giờ đã/đang diễn ra); dữ liệu doanh thu cập nhật ngay cho Dashboard (`UC-21`) |
| `T-13` | `CONFIRMED` | `NO_SHOW` | `OWNER` | - `venue.owner_id == user.id`<br>- `play_start_at + 15m <= now <= play_end_at + 24 hours` | - Cập nhật `status = NO_SHOW`, giữ `payment_status = UNPAID`<br>- Đặt `booking_slots.is_active = false`<br>- Insert `no_show_records` + tăng `users.no_show_count += 1`<br>- (Mở rộng #13) Nếu số `no_show_records` của `player_id` trong 30 ngày $\ge 3$ -> đặt `users.restricted_until = now + 7 days`<br>- Insert `booking_status_histories` | - (Mở rộng #10) Thông báo ghi nhận No-show cho `PLAYER` |

---

### 1.3. Bảng các chuyển trạng thái BỊ CẤM (Đặc tả Bộ Integration Test Tuần 8)

Bảng này làm đầu vào trực tiếp để viết bộ Integration Test (Jest + Supertest + Test PostgreSQL) ở Tuần 8, xác nhận máy trạng thái không có lỗ hổng chuyển đổi bất hợp lệ:

| Mã Test | Chuyển đổi bị cấm | Tác nhân / Kịch bản vi phạm | HTTP Status | `error_code` chuẩn hóa | Ghi chú kiểm chứng DB |
| :---: | :--- | :--- | :---: | :--- | :--- |
| `FT-01` | `COMPLETED` -> bất kỳ trạng thái nào | `OWNER` cố sửa `COMPLETED` sang `NO_SHOW` hoặc `CANCELLED` | `409` | `TERMINAL_STATE_IMMUTABLE` | `status` giữ `COMPLETED`, `payment_status` giữ `PAID_AT_VENUE` |
| `FT-02` | `NO_SHOW` -> bất kỳ trạng thái nào | `OWNER` cố sửa `NO_SHOW` sang `COMPLETED` | `409` | `TERMINAL_STATE_IMMUTABLE` | `no_show_records` không đổi |
| `FT-03` | `CANCELLED` / `REJECTED` / `EXPIRED` -> `CONFIRMED` | `OWNER` bấm duyệt đơn đã bị `EXPIRED` bởi Worker hoặc `PLAYER` vừa huỷ trước đó 1 giây | `409` | `BOOKING_STATE_CHANGED` | `booking_slots.is_active` vẫn `FALSE` |
| `FT-04` | `HOLD` -> `PENDING_CONFIRMATION` / `CONFIRMED` | `PLAYER` bấm xác nhận đơn khi `now >= hold_expires_at` | `409` | `HOLD_EXPIRED` | Đơn chuyển `EXPIRED`, nhả slot |
| `FT-05` | `HOLD` -> `COMPLETED` / `NO_SHOW` / `REJECTED` | `OWNER` gọi API duyệt/check-in trực tiếp lên đơn đang `HOLD` | `409` | `INVALID_STATE_TRANSITION` | Không thay đổi bản ghi |
| `FT-06` | `PENDING_CONFIRMATION` -> `CONFIRMED` | `OWNER` duyệt khi `now >= confirm_expires_at` (trước khi Cron kịp quét) | `409` | `CONFIRMATION_EXPIRED` | Lazy-expire sang `EXPIRED` và nhả slot |
| `FT-07` | `PENDING_CONFIRMATION` -> `REJECTED` | `OWNER` từ chối nhưng `rejected_reason` rỗng hoặc $< 5$ ký tự | `422` | `REJECTION_REASON_REQUIRED` | Đơn giữ nguyên `PENDING_CONFIRMATION` |
| `FT-08` | `PENDING_CONFIRMATION` -> `COMPLETED` / `NO_SHOW` | `OWNER` bỏ qua bước xác nhận mà đánh dấu hoàn thành ngay | `409` | `INVALID_STATE_TRANSITION` | Không thay đổi bản ghi |
| `FT-09` | `CONFIRMED` -> `CANCELLED` (`PLAYER`) | `PLAYER` cố tự huỷ khi `now > play_start_at - 2 hours` (VD: còn 1 giờ 59 phút) | `422` | `CANCELLATION_WINDOW_PASSED` | `status` giữ `CONFIRMED`, `is_active` giữ `TRUE` |
| `FT-10` | `CONFIRMED` -> `CANCELLED` (`OWNER`) | `OWNER` cố huỷ đơn sự cố khi `now >= play_start_at` (đã vào giờ chơi) | `422` | `BOOKING_ALREADY_STARTED` | `status` giữ `CONFIRMED` |
| `FT-11` | `CONFIRMED` -> `CANCELLED` (`OWNER`) | `OWNER` huỷ đơn sự cố nhưng không gửi `cancel_reason` (hoặc $< 5$ ký tự) | `422` | `CANCEL_REASON_REQUIRED` | Bị chặn cả ở DTO lẫn CHECK constraint DB |
| `FT-12` | `CONFIRMED` -> `COMPLETED` | `OWNER` đánh dấu hoàn thành trước `play_start_at` hoặc sau `play_end_at + 24 hours` | `422` | `INVALID_CHECKIN_TIME_WINDOW` | `payment_status` vẫn `UNPAID` |
| `FT-13` | `CONFIRMED` -> `NO_SHOW` | `OWNER` đánh dấu `NO_SHOW` khi chưa qua 15 phút ân hạn (`now < play_start_at + 15m`) | `422` | `NO_SHOW_GRACE_PERIOD_ACTIVE` | Không tạo `no_show_records` |
| `FT-14` | `CONFIRMED` -> `HOLD` / `PENDING_CONFIRMATION` / `REJECTED` / `EXPIRED` | Gọi sai endpoint hoặc chuyển ngược luồng | `409` | `INVALID_STATE_TRANSITION` | Không thay đổi bản ghi |
| `FT-15` | Mọi chuyển đổi chéo vai trò / chéo sở hữu | `PLAYER` gọi API `confirm`/`complete`/`no-show`; `OWNER` A huỷ/duyệt đơn thuộc cơ sở của `OWNER` B; `PLAYER` A huỷ đơn của `PLAYER` B | `403` | `FORBIDDEN_RESOURCE_ACCESS` | Bị chặn ngay tại Guard & Ownership Check |

---

### 1.4. Máy trạng thái phụ của Kèo ghép (`match_posts`)

| Trạng thái kèo | Chuyển đổi hợp lệ | Sự kiện kích hoạt |
| :--- | :--- | :--- |
| `OPEN` | -> `FULL` | `current_joined` chạm bằng `needed_players` trong giao dịch duyệt thành viên (`BR-16`); toàn bộ `match_requests` đang `PENDING` tự chuyển `REJECTED`. |
| `OPEN` | -> `CLOSED` | Chủ kèo đóng tuyển sớm (`UC-19`) hoặc Scheduler đóng khi `now >= play_start_at`; yêu cầu `PENDING` chuyển `REJECTED`, giữ nguyên người đã `APPROVED`. |
| `FULL` | -> `CLOSED` | Scheduler đóng khi `now >= play_start_at` để ẩn khỏi danh sách đang mở. |
| `OPEN` / `FULL` | -> `CANCELLED` | **Đồng bộ tự động trong cùng transaction** khi đơn đặt sân gốc (`booking_id`) chuyển `CONFIRMED -> CANCELLED` (dù bởi `PLAYER` ở `T-10` hay `OWNER` ở `T-11`); toàn bộ `match_requests` ở `PENDING`/`APPROVED` chuyển sang `CANCELLED`. |

---

## 2. Thiết kế chống đặt trùng đồng thời (Concurrency Control)

### 2.1. Kịch bản 100 request đồng thời đặt khung giờ 30 phút giao nhau

Xét kịch bản kiểm thử chịu tải **k6 (100 Virtual Users)** gửi đồng thời trong cùng 1 giây lên cùng `court_id = Sân 1`, `play_date = 2026-12-25`:
- **User A** đặt `18:00–19:30` -> tập 3 slot: `[18:00, 18:30, 19:00]`.
- **User B** đặt `19:00–20:00` -> tập 2 slot: `[19:00, 19:30]` *(giao nhau đúng 1 slot `19:00`!)*.
- **98 VUs khác** đặt các dải giao nhau với `[18:00..20:00]`.

```mermaid
sequenceDiagram
    autonumber
    participant UA as "User A (18:00-19:30)"
    participant UB as "User B (19:00-20:00)"
    participant VUS as "98 VUs khác (giao nhau)"
    participant API as "NestJS BookingsService"
    participant PG as "PostgreSQL 16\n(uq_booking_slots_active_slot)"
    participant WS as "Socket.IO Gateway"

    par Gửi đồng thời 100 POST /api/v1/bookings/hold
        UA->>API: POST hold [18:00, 18:30, 19:00]
        UB->>API: POST hold [19:00, 19:30]
        VUS->>API: POST hold (dải giờ giao nhau)
    end

    Note over API: Lớp 1: Validate 2..8 slot liền kề + Sắp xếp slot_start_time ASC\n(Triệt tiêu Deadlock theo thứ tự khóa toàn phần)

    API->>PG: Tx A: BEGIN + INSERT bookings(HOLD) + INSERT booking_slots [18:00, 18:30, 19:00]
    API->>PG: Tx B: BEGIN + INSERT bookings(HOLD) + INSERT booking_slots [19:00, 19:30]
    API->>PG: Tx 3..100: BEGIN + INSERT bookings(HOLD) + INSERT booking_slots [...]

    Note over PG: Lớp 2: B-Tree Partial Unique Index\n(court_id, play_date, slot_start_time) WHERE is_active = TRUE\nChỉ cho phép Tx A chiếm khóa nút index cho 19:00

    PG-->>API: Tx A: INSERT thành công -> COMMIT (201)
    PG--xAPI: Tx B: Lỗi SQLSTATE 23505 (vi phạm 19:00) -> ROLLBACK
    PG--xAPI: Tx 3..100: Lỗi SQLSTATE 23505 -> ROLLBACK

    API->>WS: Post-commit emit "slot.updated" (HOLD: 18:00, 18:30, 19:00)
    WS-->>UA: Cập nhật lưới lịch realtime (< 500ms)
    WS-->>UB: Cập nhật lưới lịch realtime (< 500ms)

    API-->>UA: HTTP 201 Created (booking_id, status: HOLD, hold_expires_at)

    API->>PG: Truy vấn nhanh conflicting_slots cho Tx B (SELECT slot_start_time WHERE is_active=true)
    PG-->>API: ["19:00"]
    API-->>UB: HTTP 409 Conflict (error_code: SLOT_UNAVAILABLE, conflicting_slots: ["19:00"])
    API-->>VUS: HTTP 409 Conflict (error_code: SLOT_UNAVAILABLE, conflicting_slots: [...])
```

### 2.2. Giải pháp bảo vệ 2 lớp chống Double-Booking & Triệt tiêu Deadlock

#### Lớp 1 — Kỷ luật Transaction & Sắp xếp khóa tăng dần (Application / Transaction Layer)
1. **Validate ngoài/đầu transaction:** Kiểm tra cơ sở & sân `ACTIVE`, 2–8 slot 30 phút liền nhau liên tục, nằm trong `operating_hours`, `play_start_at >= now + 15m`, `play_date <= today + 14d`, user không bị hạn chế `restricted_until`.
2. **Dọn dẹp lười có mục tiêu (Targeted Lazy-Expiry):** Trong khoảng trễ tối đa 0–15 giây trước nhịp chạy kế tiếp của Cron Worker, nếu chính các slot sắp đặt hoặc `player_id` đang bị chặn bởi 1 đơn `HOLD` đã quá `hold_expires_at`, đầu transaction chạy ngay 1 lệnh `UPDATE` nhẹ có `FOR UPDATE SKIP LOCKED` để giải phóng đơn hết hạn đó -> triệt tiêu 100% lỗi báo trùng giả (false conflict).
3. **Triệt tiêu Deadlock bằng thứ tự chèn cố định (`slot_start_time ASC`):**
   - Trong PostgreSQL, mỗi lần chèn 1 dòng vào bảng có Unique Index, transaction giữ khóa kiểm tra suy đoán (speculative insertion / row lock) trên khóa index đó cho tới khi `COMMIT` hoặc `ROLLBACK`.
   - Nếu hai transaction chèn các khóa trùng theo thứ tự ngược nhau (ví dụ Tx 1 chèn `18:30` rồi `19:00`, Tx 2 chèn `19:00` rồi `18:30`), PostgreSQL sẽ gặp Deadlock (`40P01`).
   - Bằng cách **luôn chuẩn hóa và sắp xếp mảng slot tăng dần `slot_start_time ASC`** trước khi `INSERT`, mọi transaction trên cùng `(court_id, play_date)` đều giành khóa theo đúng một chiều tăng duy nhất -> **triệt tiêu hoàn toàn chu trình chờ vòng (Circular Wait)**.
4. **Tính giá & Đóng băng nguyên tử:** Tính giá từng slot 30 phút từ `price_rules` (`NORMAL`/`PEAK`), ghi đồng bộ `bookings`, `booking_slots` (`is_active = true`) và `booking_status_histories` trong cùng một transaction.

#### Lớp 2 — Ràng buộc Partial Unique Index tại PostgreSQL (Database Invariant Layer)
- Chỉ mục duy nhất thực thi ở mức nhân CSDL:
  ```sql
  CREATE UNIQUE INDEX uq_booking_slots_active_slot
      ON booking_slots (court_id, play_date, slot_start_time)
      WHERE is_active = TRUE;

  CREATE UNIQUE INDEX uq_bookings_one_active_hold_per_player
      ON bookings (player_id)
      WHERE status = 'HOLD';
  ```
- **Xử lý mã lỗi PostgreSQL `23505` trong NestJS (`BookingsService`):**
  - Khi transaction bị ném lỗi `23505` (hoặc Prisma `P2002`), PostgreSQL tự động `ROLLBACK` sạch toàn bộ dòng `bookings` và các dòng `booking_slots` đã chèn trước đó (không bao giờ để lại bản ghi mồ côi).
  - Service kiểm tra tên constraint/index gây lỗi:
    - Nếu là **`uq_booking_slots_active_slot`**: truy vấn nhanh các `slot_start_time` đang `is_active = TRUE` trong tập slot mà client gửi lên, rồi trả **`HTTP 409 Conflict`**:
      ```json
      {
        "statusCode": 409,
        "errorCode": "SLOT_UNAVAILABLE",
        "message": "Một hoặc nhiều khung giờ bạn chọn vừa được người khác giữ chỗ.",
        "conflictingSlots": ["19:00"]
      }
      ```
    - Nếu là **`uq_bookings_one_active_hold_per_player`**: trả **`HTTP 409 Conflict`** với `errorCode: "ACTIVE_HOLD_EXISTS"` kèm `existingBookingId` để Frontend chuyển người chơi về phiên giữ chỗ đang mở.
  - **Không bao giờ trả `HTTP 500` cho tranh chấp nghiệp vụ** -> đáp ứng tuyệt đối `NFR-01` (0 bản ghi trùng, 0 lỗi `5xx` ở 50–100 VUs k6).

> **Lưu ý quan trọng về PostgreSQL Isolation Level:** Thiết kế trên hoạt động chính xác tuyệt đối ở mức cô lập mặc định **`READ COMMITTED`** của PostgreSQL (không cần đẩy lên `SERIALIZABLE` vốn dễ phát sinh lỗi `40001` phải retry hàng loạt dưới tải 100 VUs), vì Unique Index của PostgreSQL luôn kiểm tra khóa trực tiếp trên toàn bộ các tuple chưa commit và đã commit!

---

### 2.3. Chống Race Condition khi Chủ kèo duyệt thành viên (`match_posts`)

**Bài toán:** Kèo `M` có `needed_players = 2`, `current_joined = 1` (chỉ còn đúng **1 vị trí trống**). Chủ kèo mở 2 tab (hoặc nhấn đúp chuột) gửi song song 2 yêu cầu duyệt cho Người chơi B và Người chơi C. Nếu đọc-rồi-ghi không có khóa dòng (`SELECT` thường -> kiểm tra `1 < 2` -> `UPDATE`), cả hai request đều thấy `1 < 2` và duyệt vượt sĩ số lên `3/2`!

**Giải pháp khóa bi quan (`SELECT ... FOR UPDATE`) trong PostgreSQL Transaction:**

```sql
-- Chạy bên trong prisma.$transaction(async (tx) => { ... })
-- Bước 1: Khóa độc quyền hàng match_posts -> mọi request duyệt song song trên cùng kèo phải xếp hàng tuần tự
SELECT id, host_user_id, status, needed_players, current_joined, play_start_at
FROM match_posts
WHERE id = $1
FOR UPDATE;

-- Bước 2 (Ứng dụng kiểm tra):
--   - host_user_id === currentUserId            (nếu sai -> 403 FORBIDDEN_RESOURCE_ACCESS)
--   - play_start_at > NOW()                     (nếu sai -> 409 MATCH_ALREADY_STARTED)
--   - status === 'OPEN'                         (nếu sai -> 409 MATCH_ALREADY_FULL / MATCH_NOT_OPEN)
--   - current_joined < needed_players           (nếu sai -> 409 MATCH_ALREADY_FULL)

-- Bước 3: Khóa và kiểm tra yêu cầu cần duyệt vẫn đang PENDING
SELECT id, status
FROM match_requests
WHERE id = $2 AND match_post_id = $1
FOR UPDATE;
--   - Nếu status !== 'PENDING' -> 409 REQUEST_ALREADY_PROCESSED

-- Bước 4: Duyệt yêu cầu & tăng current_joined nguyên tử (được bảo vệ thêm bởi CHECK current_joined <= needed_players)
UPDATE match_requests
SET status = 'APPROVED',
    responded_by = $3,
    responded_at = NOW(),
    updated_at = NOW()
WHERE id = $2;

UPDATE match_posts
SET current_joined = current_joined + 1,
    status = CASE
        WHEN current_joined + 1 >= needed_players THEN 'FULL'::match_status
        ELSE status
    END,
    closed_at = CASE
        WHEN current_joined + 1 >= needed_players THEN NOW()
        ELSE closed_at
    END,
    updated_at = NOW()
WHERE id = $1
RETURNING current_joined, needed_players, status;

-- Bước 5: Nếu status vừa chuyển sang 'FULL', tự động từ chối toàn bộ yêu cầu PENDING còn lại trong cùng transaction
UPDATE match_requests
SET status = 'REJECTED',
    response_reason = 'Kèo đã đủ người',
    responded_by = NULL,
    responded_at = NOW(),
    updated_at = NOW()
WHERE match_post_id = $1
  AND status = 'PENDING';
```

- **Kết quả đảm bảo (`NFR-02`):** Với 20 request duyệt song song vào 1 vị trí cuối, duy nhất request đầu tiên khóa được hàng khi `status = 'OPEN'`, duyệt thành công và đổi kèo thành `FULL`; 19 request xếp hàng sau khi được mở khóa sẽ đọc ngay bản ghi mới nhất (`status = 'FULL'`), rollback tức thì và nhận `HTTP 409 Conflict` (`MATCH_ALREADY_FULL`).

---

## 3. Cơ chế TTL & Worker dọn dẹp (PostgreSQL Single Source of Truth)

### 3.1. Nguyên tắc phối hợp PostgreSQL + Redis + NestJS Scheduler

| Thành phần | Vai trò chính xác | Xử lý khi xảy ra sự cố (Failure Mode) |
| :--- | :--- | :--- |
| **PostgreSQL (`hold_expires_at`, `confirm_expires_at`)** | **Nguồn chân lý duy nhất (Single Source of Truth)** quyết định một đơn đã hết hạn hay chưa và thực thi nhả `booking_slots.is_active = false`. | Dữ liệu bền vững trên đĩa; restart backend/Redis không làm mất hạn hết giờ và **không bao giờ tạo orphan lock** (`NFR-05`). |
| **NestJS Scheduler Worker (`@nestjs/schedule`)** | Chạy định kỳ mỗi **15 giây** (`BOOKING_EXPIRY_CRON_SECONDS=15`) quét hàng loạt các đơn `HOLD` / `PENDING_CONFIRMATION` đã quá hạn bằng **`FOR UPDATE SKIP LOCKED`**, chuyển sang `EXPIRED`, đặt `is_active = false` và phát sự kiện Socket.IO `slot.released`. | Dùng `SKIP LOCKED` nên an toàn tuyệt đối nếu có nhiều instance NestJS chạy cùng lúc, hoặc khi một đơn đang được người dùng/chủ sân thao tác đúng giây thứ 15 (`NFR-06`). |
| **Lazy Check trên API Read & Write** | - **API đọc lưới lịch (`GET /schedule`):** lọc bỏ hiển thị các đơn `HOLD`/`PENDING_CONFIRMATION` đã quá hạn (`expires_at <= NOW()`).<br>- **API tạo `HOLD` / xác nhận đơn:** tự động chuyển `EXPIRED` cho đơn quá hạn nếu gặp trong khoảng khe hở 0–15s trước nhịp Worker. | Thu hẹp độ trễ cảm nhận thực tế về **~0 giây** đối với người dùng, vừa giữ tải Worker nhẹ (15s/nhịp) vừa thỏa chặt mục tiêu `NFR-05`. |
| **Redis 7 (Tùy chọn hỗ trợ)** | - Lưu key nhẹ `sportslot:hold:{bookingId}` với TTL = `BOOKING_HOLD_TTL_SECONDS` phục vụ kiểm tra/đếm ngược nhanh.<br>- Lưu bộ đếm Rate Limiting (`NFR-10`) và chạy `@socket.io/redis-adapter`. | **Không** dùng Redis Keyspace Notification làm cơ chế duy nhất nhả slot (tránh rủi ro mất event khi restart). Nếu Redis gặp sự cố ngắn hạn, PostgreSQL + Worker vẫn đảm bảo 100% tính đúng đắn. |

---

### 3.2. Truy vấn SQL cốt lõi của `BookingExpiryWorker` (`FOR UPDATE SKIP LOCKED`)

Mỗi 15 giây, Worker thực hiện theo từng batch tối đa 100 bản ghi trong transaction ngắn (tránh khóa bảng lâu):

```sql
-- ============================================================================
-- TÁC VỤ 1: Dọn dẹp HOLD & PENDING_CONFIRMATION quá hạn (chạy mỗi 15 giây)
-- ============================================================================
WITH expired_candidates AS (
    SELECT id, status AS old_status, venue_id, court_id, play_date
    FROM bookings
    WHERE (status = 'HOLD'                 AND hold_expires_at    <= NOW())
       OR (status = 'PENDING_CONFIRMATION' AND confirm_expires_at <= NOW())
    ORDER BY COALESCE(hold_expires_at, confirm_expires_at) ASC
    LIMIT 100
    FOR UPDATE SKIP LOCKED
),
updated_bookings AS (
    UPDATE bookings b
    SET status = 'EXPIRED',
        updated_at = NOW()
    FROM expired_candidates ec
    WHERE b.id = ec.id
    RETURNING b.id, ec.old_status, b.venue_id, b.court_id, b.play_date
),
released_slots AS (
    UPDATE booking_slots bs
    SET is_active = FALSE,
        updated_at = NOW()
    FROM updated_bookings ub
    WHERE bs.booking_id = ub.id
      AND bs.is_active = TRUE
    RETURNING bs.booking_id, bs.venue_id, bs.court_id, bs.play_date, bs.slot_start_time
),
inserted_histories AS (
    INSERT INTO booking_status_histories (booking_id, from_status, to_status, actor_id, actor_type, reason)
    SELECT
        ub.id,
        ub.old_status,
        'EXPIRED'::booking_status,
        NULL,
        'SYSTEM'::history_actor_type,
        CASE
            WHEN ub.old_status = 'HOLD' THEN 'Tự động hết hạn giữ chỗ tạm (HOLD TTL)'
            ELSE 'Tự động hết hạn do quá thời gian chủ sân xác nhận'
        END
    FROM updated_bookings ub
)
SELECT
    rs.booking_id,
    rs.venue_id,
    rs.court_id,
    rs.play_date,
    rs.slot_start_time
FROM released_slots rs;
```

**Luồng xử lý sau khi Transaction Commit trong `BookingExpiryWorker`:**
1. Gom nhóm kết quả `released_slots` theo khóa phòng `(venue_id, play_date)`.
2. Với mỗi phòng `venue:{venueId}:date:{YYYY-MM-DD}`, phát 1 sự kiện Socket.IO `slot.released` chứa danh sách các `(court_id, slot_start_time)` vừa được giải phóng -> tất cả trình duyệt đang mở lưới lịch cập nhật ô sân về màu **Trống** tức thì (`NFR-03`).
3. Đồng thời chạy tác vụ nhẹ đóng các kèo đã đến giờ chơi:
   ```sql
   WITH due_matches AS (
       SELECT id FROM match_posts
       WHERE status IN ('OPEN', 'FULL')
         AND play_start_at <= NOW()
       LIMIT 100
       FOR UPDATE SKIP LOCKED
   )
   UPDATE match_posts mp
   SET status = 'CLOSED', closed_at = NOW(), updated_at = NOW()
   FROM due_matches dm
   WHERE mp.id = dm.id;
   ```

---

### 3.3. Cấu hình biến môi trường `.env` (Linh hoạt cho Vận hành, Demo & k6 Test)

Toàn bộ hằng số thời gian **tuyệt đối không hard-code** trong source code mà đọc từ `ConfigService` qua tệp `.env`:

| Biến môi trường (`.env`) | Giá trị mặc định (Chốt SRS) | Profile Demo / k6 Test | Ý nghĩa & Quy tắc áp dụng |
| :--- | :---: | :---: | :--- |
| `BOOKING_HOLD_TTL_SECONDS` | `300` *(5 phút)* | `15` *(15 giây)* | Thời hạn giữ chỗ tạm `HOLD` (`BR-08`, Q2). |
| `OWNER_CONFIRM_TTL_SECONDS` | `1800` *(30 phút)* | `30` *(30 giây)* | Thời hạn tối đa chờ chủ sân duyệt `PENDING_CONFIRMATION` (`BR-09`, Q2). |
| `BOOKING_CANCEL_CUTOFF_HOURS` | `2` *(2 giờ)* | `2` *(hoặc mock clock)* | Mốc cố định toàn hệ thống trước giờ chơi mà `PLAYER` được tự huỷ đơn `CONFIRMED` (`BR-10`, Q5). |
| `BOOKING_MIN_LEAD_TIME_MINUTES` | `15` *(15 phút)* | `15` | Khoảng cách tối thiểu từ hiện tại tới `play_start_at` để đặt sân (`BR-02`) và chặn trên `confirm_expires_at` (`BR-09`). |
| `BOOKING_EXPIRY_CRON_SECONDS` | `15` *(15 giây)* | `5` *(5 giây)* | Chu kỳ chạy `BookingExpiryWorker` (`FOR UPDATE SKIP LOCKED`). |
| `NO_SHOW_GRACE_PERIOD_MINUTES` | `15` *(15 phút)* | `1` *(1 phút)* | Thời gian ân hạn sau `play_start_at` trước khi `OWNER` được đánh dấu `NO_SHOW` (`BR-12`). |
| `CHECKIN_WINDOW_AFTER_END_HOURS` | `24` *(24 giờ)* | `24` | Cửa sổ tối đa sau `play_end_at` để `OWNER` chốt `COMPLETED` hoặc `NO_SHOW` (`BR-11`, `BR-12`). |
| `NO_SHOW_RESTRICTION_THRESHOLD` | `3` *(3 lần)* | `3` | Ngưỡng số lần `NO_SHOW` kích hoạt hạn chế đặt sân (Mở rộng #13, `BR-13`). |
| `NO_SHOW_RESTRICTION_WINDOW_DAYS` | `30` *(30 ngày)* | `30` | Cửa sổ trượt đếm số lần `NO_SHOW` trên `no_show_records`. |
| `NO_SHOW_RESTRICTION_LOCK_DAYS` | `7` *(7 ngày)* | `7` | Số ngày khoá quyền tạo đơn `HOLD` khi vượt ngưỡng `NO_SHOW`. |

---

### 3.4. Quy ước sự kiện Socket.IO (Đồng bộ lưới lịch thời gian thực)

Mọi client mở trang chi tiết cơ sở ngày `D` tham gia (join) đúng phòng **`venue:{venueId}:date:{YYYY-MM-DD}`**. Payload chuẩn hóa giúp Frontend cập nhật cục bộ từng ô 30 phút (tránh re-fetch toàn trang khi không cần thiết):

| Tên sự kiện (`Event`) | Phòng nhận (`Room`) | Payload JSON mẫu | Khi nào phát |
| :--- | :--- | :--- | :--- |
| `slot.updated` | `venue:{venueId}:date:{playDate}` | `{ "bookingId": "uuid", "courtId": "uuid", "playDate": "2026-12-25", "slots": ["18:00", "18:30", "19:00"], "status": "HOLD", "holdExpiresAt": "2026-12-25T10:05:00Z", "emittedAt": "..." }` | Sau commit `T-01` (`HOLD`), `T-02` (`PENDING_CONFIRMATION`), `T-03`/`T-06` (`CONFIRMED`) |
| `slot.released` | `venue:{venueId}:date:{playDate}` | `{ "bookingId": "uuid", "courtId": "uuid", "playDate": "2026-12-25", "slots": ["18:00", "18:30", "19:00"], "reason": "EXPIRED", "emittedAt": "..." }` | Sau commit `T-04`, `T-05`, `T-07`, `T-08`, `T-09`, `T-10`, `T-11` |
| `match.cancelled` | `match:{matchPostId}` *(hoặc user rooms)* | `{ "matchPostId": "uuid", "bookingId": "uuid", "cancelledByRole": "OWNER", "reason": "Mất điện khu vực sân", "emittedAt": "..." }` | Sau commit `T-10` / `T-11` khi đơn bị huỷ có gắn kèo `OPEN`/`FULL` |
