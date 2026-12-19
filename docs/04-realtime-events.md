# ĐẶC TẢ GIAO THỨC THỜI GIAN THỰC (SOCKET.IO REALTIME EVENTS)
## Hệ thống Đặt sân Cầu lông Trực tuyến — SportSlot (GR2)

---

### Thông tin tài liệu

| Hạng mục | Nội dung |
| :--- | :--- |
| **Sản phẩm** | **SportSlot** |
| **Công nghệ đã chốt** | **Backend:** NestJS `@nestjs/websockets` + `@nestjs/platform-socket.io` (Socket.IO v4) · **Frontend:** React (Vite, TypeScript) + `socket.io-client` v4 · **Scale Adapter:** `@socket.io/redis-adapter` (Redis 7) |
| **Tài liệu liên quan** | [docs/02-architecture-and-erd.md](./02-architecture-and-erd.md) · [docs/03-state-machine-and-concurrency.md](./03-state-machine-and-concurrency.md) · [docs/api/openapi.yaml](./api/openapi.yaml) |
| **Mục tiêu NFR** | `NFR-03` (Độ trễ `p95 < 500 ms`, `p99 < 1000 ms`) · `NFR-04` (Tối thiểu 500 kết nối đồng thời, tự reconnect $\le 5$ giây + refetch snapshot) |

> **Ghi chú đồng bộ tên sự kiện:** Trong tài liệu [03-state-machine-and-concurrency.md](./03-state-machine-and-concurrency.md), các bước phát sự kiện được mô tả khái niệm theo 2 nhánh cập nhật/nhả slot. Tại hợp đồng giao thức chính thức này, toàn bộ 6 chuyển đổi tác động tới lưới lịch (`HOLD`, `PENDING_CONFIRMATION`, `CONFIRMED`, `CANCELLED`, `REJECTED`, `EXPIRED`) được **chuẩn hóa thống nhất về 1 sự kiện duy nhất `slot:updated`** trên namespace `/schedule`, giúp Frontend chỉ cần duy trì 1 reducer/handler cập nhật ô lịch duy nhất và dễ kiểm thử.

---

## 1. Cấu hình Kết nối, Namespace & Quy ước Phòng (Rooms)

### 1.1. Endpoint & Namespace

| Thuộc tính | Giá trị chuẩn | Ghi chú kỹ thuật |
| :--- | :--- | :--- |
| **Socket.IO Path (qua Nginx)** | `/socket.io/` | Nginx cấu hình `proxy_http_version 1.1`, `Upgrade $http_upgrade`, `Connection "upgrade"`, `proxy_read_timeout 86400s`. |
| **Namespace đồng bộ lịch** | **`/schedule`** | Tách riêng không gian tên cho lưới lịch; sẵn sàng thêm `/notifications` (Mở rộng #10) hoặc `/chat` (ĐATN) mà không xung đột sự kiện. |
| **Transport ưu tiên** | `["websocket", "polling"]` | Ưu tiên nâng cấp thẳng lên WebSocket để giảm độ trễ handshake; tự động fallback về HTTP long-polling nếu mạng công ty chặn WS. |
| **Xác thực Handshake** | **Optional Bearer JWT** (`auth: { token }`) | Trang xem lịch cơ sở công khai cho cả khách chưa đăng nhập. Nếu client gửi `auth.token`, Gateway xác thực JWT và gắn `socket.data.userId` / `socket.data.role`. Nếu token không hợp lệ hoặc hết hạn, server vẫn cho kết nối ở chế độ khách (hoặc client tự refresh token). |
| **Bảo mật dữ liệu Broadcast** | **0% PII trong phòng công khai** | Sự kiện `slot:updated` phát tới phòng công khai **tuyệt đối không chứa** `email`, `phone`, `full_name` hay `player_id` của người đặt sân. |

### 1.2. Quy ước đặt tên Phòng (Room Naming Convention)

Mỗi lưới lịch theo cơ sở và ngày tương ứng với duy nhất 1 phòng Socket.IO:

```text
venue:{venueId}:date:{YYYY-MM-DD}
```

- **Ví dụ:** `venue:550e8400-e29b-41d4-a716-446655440000:date:2026-12-25`
- **Quy tắc kiểm tra đầu vào tại Gateway:**
  1. `venueId` phải đúng định dạng UUID v4.
  2. `playDate` phải đúng định dạng `YYYY-MM-DD` (múi giờ `Asia/Ho_Chi_Minh`) và nằm trong cửa sổ hợp lệ (`today - 1 day` đến `today + 14 days`, hỗ trợ chủ sân xem lịch hôm nay/hôm qua và người chơi xem trước 14 ngày theo `BR-03`).
  3. **Giới hạn phòng mỗi socket:** Khi client gửi `schedule:join` sang một phòng `(venueId, playDate)` mới, Gateway khuyến nghị (và Frontend chủ động gửi `schedule:leave`) rời phòng lịch cũ trước khi tham gia phòng mới để tránh nhận sự kiện thừa khi người chơi chuyển ngày liên tục.

---

## 2. Hợp đồng Sự kiện (Event Contract)

### 2.1. Sự kiện Client -> Server

#### A. `schedule:join` — Tham gia phòng theo dõi lưới lịch của cơ sở theo ngày
- **Mục đích:** Đăng ký nhận mọi cập nhật realtime `slot:updated` của cơ sở `venueId` vào ngày `playDate`.
- **Payload gửi lên (JSON):**
  ```json
  {
    "venueId": "550e8400-e29b-41d4-a716-446655440000",
    "playDate": "2026-12-25"
  }
  ```
- **Acknowledgement (Ack callback trả về Client):**
  - *Thành công:*
    ```json
    {
      "ok": true,
      "room": "venue:550e8400-e29b-41d4-a716-446655440000:date:2026-12-25",
      "serverTime": "2026-12-25T10:00:00.120Z"
    }
    ```
  - *Thất bại (tham số sai định dạng):*
    ```json
    {
      "ok": false,
      "errorCode": "INVALID_ROOM_PARAMS",
      "message": "venueId hoặc playDate không hợp lệ."
    }
    ```

#### B. `schedule:leave` — Rời phòng lưới lịch khi đổi ngày / rời trang
- **Payload gửi lên (JSON):**
  ```json
  {
    "venueId": "550e8400-e29b-41d4-a716-446655440000",
    "playDate": "2026-12-25"
  }
  ```
- **Acknowledgement:**
  ```json
  {
    "ok": true
  }
  ```

---

### 2.2. Sự kiện Server -> Client

#### `slot:updated` — Thông báo thay đổi trạng thái một hoặc nhiều slot 30 phút

- **Phạm vi phát:** `this.server.to("venue:${venueId}:date:${playDate}").emit('slot:updated', payload)`
- **Nguyên tắc Post-Commit Emission (Bắt buộc):** NestJS Service **chỉ gọi Gateway phát sự kiện SAU KHI `prisma.$transaction()` đã `COMMIT` thành công** vào PostgreSQL. Nếu transaction bị rollback (VD lỗi `23505`), tuyệt đối không phát sự kiện.

- **Cấu trúc Payload JSON chuẩn:**
  ```json
  {
    "eventId": "f47ac10b-58cc-4372-a567-0e02b2c3d479",
    "venueId": "550e8400-e29b-41d4-a716-446655440000",
    "courtId": "660e8400-e29b-41d4-a716-446655440111",
    "playDate": "2026-12-25",
    "bookingId": "770e8400-e29b-41d4-a716-446655440222",
    "slots": ["18:00", "18:30", "19:00"],
    "status": "HOLD",
    "availabilityStatus": "HELD",
    "holdExpiresAt": "2026-12-25T10:05:00.000Z",
    "confirmExpiresAt": null,
    "serverTime": "2026-12-25T10:00:00.120Z"
  }
  ```

#### Bảng ánh xạ 1-1 Payload Socket.IO <-> CSDL PostgreSQL (`docs/02-architecture-and-erd.md`)

| Trường JSON (`slot:updated`) | Kiểu dữ liệu | Cột tương ứng trong PostgreSQL | Ý nghĩa |
| :--- | :--- | :--- | :--- |
| `eventId` | `UUID` | *(Sinh mỗi lần emit)* | Mã định danh duy nhất sự kiện, phục vụ log truy vết độ trễ (`NFR-03`) và chống xử lý trùng. |
| `venueId` | `UUID` | `bookings.venue_id` / `booking_slots.venue_id` | Mã cơ sở (`venues.id`). |
| `courtId` | `UUID` | `bookings.court_id` / `booking_slots.court_id` | Mã sân con (`courts.id`) có slot bị thay đổi. |
| `playDate` | `YYYY-MM-DD` | `bookings.play_date` / `booking_slots.play_date` | Ngày chơi theo múi giờ `Asia/Ho_Chi_Minh`. |
| `bookingId` | `UUID` | `bookings.id` | Mã đơn đặt sân; giúp Frontend đối chiếu xem slot `HOLD` có phải của chính phiên giữ chỗ hiện tại của mình hay của người khác. |
| `slots` | `string[]` | `booking_slots.slot_start_time[]` | Mảng các mốc bắt đầu slot 30 phút (đã sắp xếp tăng dần `HH:mm`, VD `["18:00", "18:30", "19:00"]`). |
| `status` | `BookingStatus` | `bookings.status` | Một trong 6 giá trị tác động lịch: `HOLD`, `PENDING_CONFIRMATION`, `CONFIRMED`, `CANCELLED`, `REJECTED`, `EXPIRED`. |
| `availabilityStatus` | `SlotAvailabilityStatus` | *(Ánh xạ sang lưới lịch OpenAPI)* | Giá trị hiển thị chuẩn hóa cho UI: `HELD`, `BOOKED`, hoặc `AVAILABLE` (khớp 100% enum `SlotAvailabilityStatus` trong `openapi.yaml`). |
| `holdExpiresAt` | `ISO-8601 \| null` | `bookings.hold_expires_at` | Mốc hết hạn giữ chỗ tạm (chỉ có giá trị khi `status = HOLD`, còn lại `null`). |
| `confirmExpiresAt` | `ISO-8601 \| null` | `bookings.confirm_expires_at` | Mốc hết hạn chờ chủ sân duyệt (chỉ có giá trị khi `status = PENDING_CONFIRMATION`, còn lại `null`). |
| `serverTime` | `ISO-8601` | `NOW()` (PostgreSQL / Server UTC) | Dấu thời gian chuẩn server dùng để tính `clockOffsetMs` cho đồng hồ đếm ngược và chặn sự kiện cũ ghi đè sự kiện mới. |

#### Bảng ánh xạ đầy đủ 6 trạng thái kích hoạt `slot:updated`

| Chuyển trạng thái (`docs/03`) | `status` gửi trong payload | `availabilityStatus` | `holdExpiresAt` | Hành vi cập nhật tức thì trên Lưới lịch Frontend |
| :--- | :--- | :--- | :---: | :--- |
| `[*] -> HOLD` (`T-01`) | `HOLD` | `HELD` | `ISO-8601` | Chuyển các ô trong `slots[]` sang màu **Đang giữ chỗ** (vàng hổ phách); nếu người dùng hiện tại đang chọn trùng ô nào -> bỏ chọn & hiện toast cảnh báo. |
| `HOLD -> PENDING_CONFIRMATION` (`T-02`) | `PENDING_CONFIRMATION` | `BOOKED` | `null` | Chuyển các ô sang màu **Đã đặt / Chờ duyệt**, xoá bộ đếm ngược hold của các ô đó. |
| `HOLD -> CONFIRMED` (`T-03`) hoặc `PENDING_CONFIRMATION -> CONFIRMED` (`T-06`) | `CONFIRMED` | `BOOKED` | `null` | Giữ/chuyển các ô sang màu **Đã đặt** (chắc chắn không thể chọn). |
| `HOLD / PENDING / CONFIRMED -> CANCELLED` (`T-04`, `T-08`, `T-10`, `T-11`) | `CANCELLED` | `AVAILABLE` | `null` | Mở khóa các ô trong `slots[]` về màu **Trống** (trừ trường hợp slot đó đã qua mốc `now + 15m` -> giữ `CLOSED`). |
| `PENDING_CONFIRMATION -> REJECTED` (`T-07`) | `REJECTED` | `AVAILABLE` | `null` | Mở khóa các ô về màu **Trống** (nếu còn trước `now + 15m`). |
| `HOLD / PENDING -> EXPIRED` (`T-05`, `T-09` bởi Worker 15s) | `EXPIRED` | `AVAILABLE` | `null` | Mở khóa các ô về màu **Trống** (nếu còn trước `now + 15m`). Nếu đây là phiên `HOLD` của chính user hiện tại -> đóng Sticky Footer giữ chỗ & hiện thông báo hết hạn 5 phút. |

---

## 3. Chiến lược Đồng bộ khi Rớt mạng, Đổi Tab & Chống lệch Trạng thái

WebSocket không đảm bảo lưu lại các gói tin bị rơi trong khoảng thời gian client mất mạng hoặc trình duyệt di động đưa tab vào trạng thái ngủ đông (*background tab throttling*). Do đó, Frontend áp dụng chiến lược **Snapshot + Delta Stream + Auto-Reconciliation**:

```mermaid
sequenceDiagram
    autonumber
    participant UI as "React Client\n(useVenueSchedule hook)"
    participant REST as "NestJS REST API\n(/api/v1/venues/:id/availability)"
    participant WS as "NestJS Socket.IO Gateway\n(Namespace /schedule)"

    Note over UI: Người dùng mở trang cơ sở V ngày D
    UI->>WS: Connect (/schedule) + emit "schedule:join" { venueId, playDate }
    WS-->>UI: Ack { ok: true, room, serverTime }
    UI->>REST: GET /venues/{venueId}/availability?date={playDate}
    REST-->>UI: Snapshot 34 ô/sân + server_time (lưu snapshotTime)
    Note over UI: Cập nhật clockOffsetMs = Date.parse(server_time) - Date.now()

    WS-->>UI: slot:updated (HOLD: Sân 1 [18:00, 18:30])
    Note over UI: Kiểm tra event.serverTime >= lastUpdated[slot] -> Patch cục bộ ô lưới

    Note over UI,WS: --- TÌNH HUỐNG 1: RỚT MẠNG / RESTART SERVER ---
    WS--xUI: disconnect (transport close / ping timeout)
    Note over UI: Hiện badge vàng "Đang kết nối lại..."\nSocket.IO tự thử reconnect (backoff 1s -> 2s -> 4s -> max 5s)
    UI->>WS: Reconnect thành công (sự kiện "connect")
    UI->>WS: Re-emit "schedule:join" { venueId, playDate }
    WS-->>UI: Ack { ok: true }
    UI->>REST: Refetch GET /venues/{venueId}/availability?date={playDate}
    REST-->>UI: Snapshot mới nhất (bù toàn bộ sự kiện rơi lúc offline)
    Note over UI: Hiện lại badge xanh "Trực tuyến"

    Note over UI,REST: --- TÌNH HUỐNG 2: ĐỔI TAB TRÌNH DUYỆT ---
    Note over UI: document.visibilityState: hidden -> visible (sau > 15s)
    UI->>REST: Refetch GET /venues/{venueId}/availability?date={playDate}
    REST-->>UI: Snapshot đồng bộ lại tuyệt đối
```

### 3.1. Bốn nguyên tắc cài đặt bắt buộc trên React (`socket.io-client`)

1. **Tham gia phòng trước, tải Snapshot ngay sau đó (Join-then-Fetch):**
   - Trong `useEffect` theo `(venueId, playDate)`, gọi `schedule:join` và đồng thời gọi REST `GET /venues/{venueId}/availability?date={playDate}` (kèm `AbortController` để hủy request cũ khi người dùng bấm đổi ngày liên tục).
   - Mọi sự kiện `slot:updated` đến trong lúc Snapshot đang tải sẽ được kiểm tra dấu thời gian `serverTime`: chỉ áp dụng nếu `Date.parse(event.serverTime) >= Date.parse(slotLastServerTime)` để tuyệt đối không cho Snapshot cũ ghi đè Delta mới hơn.
2. **Tự động Reconnect & Re-sync (đáp ứng `NFR-04`):**
   - Cấu hình `socket.io-client` chuẩn:
     ```ts
     // Tham khảo cấu hình chuẩn cho module realtime Frontend
     const socket = io('/schedule', {
       path: '/socket.io',
       transports: ['websocket', 'polling'],
       reconnection: true,
       reconnectionDelay: 1000,
       reconnectionDelayMax: 5000, // Tối đa 5 giây theo NFR-04
       randomizationFactor: 0.3,
       auth: () => ({ token: getAccessToken() }),
     });
     ```
   - Đăng ký chung một handler trên sự kiện `socket.on('connect', ...)` (Socket.IO tự kích hoạt `connect` ở **cả lần kết nối đầu tiên lẫn mọi lần reconnect sau mất mạng**):
     - Gửi lại `schedule:join` cho `(venueId, playDate)` hiện tại (vì khi server restart hoặc socket đổi ID, tư cách thành viên room cũ không còn).
     - Gọi ngay `refetchAvailability()` để kéo lại Snapshot toàn lưới lịch, bù 100% các sự kiện đã phát sinh trong lúc rớt mạng.
3. **Đồng bộ khi quay lại Tab (`visibilitychange` & `online`):**
   - Lưu mốc `lastHiddenAt` khi `document.visibilityState === 'hidden'`.
   - Khi chuyển lại `'visible'` sau $> 15$ giây (hoặc khi trình duyệt bắn sự kiện `window.addEventListener('online')`), kiểm tra `socket.connected` (gọi `socket.connect()` nếu đang ngắt) và gọi `refetchAvailability()` để làm mới lưới lịch tức thì.
4. **Hiệu chỉnh lệch đồng hồ máy khách (`clockOffsetMs`) cho bộ đếm ngược TTL `5:00`:**
   - Từ `server_time` (REST) hoặc `serverTime` (Socket.IO), tính `clockOffsetMs = Date.parse(serverTime) - Date.now()`.
   - Mỗi giây tính thời gian giữ chỗ còn lại: `remainingMs = Math.max(0, Date.parse(holdExpiresAt) - (Date.now() + clockOffsetMs))`. Nhờ đó dù máy tính người chơi chạy sai giờ 3 phút, bộ đếm ngược vẫn về `00:00` đúng khớp thời điểm PostgreSQL hết hạn!

---

## 4. Hạ tầng Nginx Reverse Proxy & Scale-out Redis Adapter

### 4.1. Cấu hình Nginx bắt buộc cho WebSocket Upgrade (`/socket.io/`)

```nginx
location /socket.io/ {
    proxy_pass http://backend:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 86400s;
    proxy_send_timeout 86400s;
}
```

### 4.2. Khả năng mở rộng đa Instance với Redis Pub/Sub Adapter

- Ở GR2 (1 container NestJS), Socket.IO mặc định phát trực tiếp trong bộ nhớ (in-memory adapter) với độ trễ nội bộ `< 5 ms`.
- Khi bật biến môi trường `REDIS_URL` và gắn `@socket.io/redis-adapter` (sử dụng cặp Pub/Sub client trên Redis 7 đã có sẵn trong `docker-compose.yml`), mọi sự kiện `slot:updated` phát ra từ NestJS Instance #1 (hoặc từ `BookingExpiryWorker` tách riêng ở ĐATN) sẽ tự động đồng bộ sang mọi client đang kết nối tới Instance #2, #3 mà **không phải sửa bất kỳ dòng code nào ở nghiệp vụ hay Frontend**.
