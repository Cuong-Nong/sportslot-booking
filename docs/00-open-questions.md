# Danh mục Câu hỏi Chốt Quyết định trước Tuần 2 — SportSlot (GR2)

> **Hướng dẫn sử dụng:** Tài liệu [docs/01-srs.md](./01-srs.md) hiện đang áp dụng các **phương án đề xuất mặc định** từ góc nhìn BA/SA. Vui lòng rà soát **5 quyết định dưới đây**, đánh dấu `[x]` vào phương án chọn (hoặc ghi chú tùy chỉnh) trước khi bước sang **Tuần 2 (Thiết kế ERD, State Machine và Đặc tả API)**.

---

### Q1. Quy ước độ dài 1 khung giờ chuẩn (Slot Granularity)
- **Liên kết SRS:** `BR-01`, `BR-04`, `BR-05`
- **Tác động tới Tuần 2:** Quyết định cấu trúc bảng `booking_slots`, độ mịn của lưới lịch (17 giờ mở cửa = 34 cột nếu 30 phút vs 17 cột nếu 60 phút), quy tắc validate bảng giá và độ phức tạp giao diện lưới lịch.
- **Các phương án:**
  - **Phương án A *(Đề xuất — Đang áp dụng trong SRS)*:** 1 slot cơ sở = **30 phút**, thời lượng tối thiểu mỗi đơn = **2 slot (60 phút)**, tối đa **8 slot (4 giờ)**.
    - *Ưu điểm:* Sát thực tế cầu lông tại Việt Nam (nhóm chơi rất hay đặt **1,5 giờ** như `17:30–19:00` hoặc `18:30–20:00`); thể hiện rõ năng lực tính giá vắt qua ranh giới giờ thường/cao điểm (`16:30–18:00`).
    - *Nhược điểm:* Lưới lịch nhiều ô hơn gấp đôi (cần thiết kế UI cuộn ngang/gọn gàng).
  - **Phương án B:** 1 slot cơ sở = **60 phút** (bội số chẵn giờ `17:00–18:00`, `18:00–19:00`), tối thiểu 1 slot, tối đa 4 slot.
    - *Ưu điểm:* Lưới lịch đơn giản, ít bản ghi `booking_slots` hơn một nửa, giảm công sức làm UI.
    - *Nhược điểm:* Không hỗ trợ ca chơi 1,5 giờ hay bắt đầu từ `:30` (khá phổ biến ngoài thực tế).
- **Quyết định chốt của bạn:**
  - [X] Phương án A (Slot 30 phút, tối thiểu 60 phút)
  - [ ] Phương án B (Slot 60 phút)
  - **Ghi chú thêm:** `...`

---

### Q2. Thời hạn giữ chỗ tạm `HOLD` (TTL) & Thời hạn tối đa chờ chủ sân duyệt (`PENDING_CONFIRMATION`)
- **Liên kết SRS:** `BR-08`, `BR-09`, `NFR-05`
- **Tác động tới Tuần 2:** Quyết định tham số mặc định trong cấu hình Redis/Scheduler, giá trị tính `hold_expires_at`, `confirm_expires_at`, và kịch bản demo bảo vệ (cần dễ cấu hình rút ngắn khi chạy test k6/demo).
- **Các phương án:**
  - **Phương án A *(Đề xuất — Đang áp dụng trong SRS)*:**
    - `HOLD` TTL = **5 phút** (đủ cho người chơi xem giá, xác nhận đơn ở GR2 và đủ để quét mã VietQR ở ĐATN, giảm thời gian khóa sân ảo).
    - Chờ chủ sân duyệt (`PENDING_CONFIRMATION`) tối đa **30 phút**, có chặn trên trước giờ chơi 15 phút: $\min(\text{submitted\_at} + 30\text{p},\ \text{play\_start\_time} - 15\text{p})$.
  - **Phương án B:**
    - `HOLD` TTL = **10 phút**.
    - Chờ chủ sân duyệt tối đa **60 phút**, chặn trên trước giờ chơi 15 phút.
- **Quyết định chốt của bạn:**
  - [X] Phương án A (`HOLD` = 5 phút; Chờ duyệt = 30 phút)
  - [ ] Phương án B (`HOLD` = 10 phút; Chờ duyệt = 60 phút)
  - [ ] Tùy chỉnh khác: `HOLD = ... phút; Chờ duyệt = ... phút`

---

### Q3. Chốt Stack Công nghệ (Backend, Frontend & Kênh Realtime)
- **Liên kết SRS:** Toàn bộ kiến trúc kỹ thuật Tuần 2 (`API Spec`, `Realtime Protocol`, `Docker Compose`)
- **Tác động tới Tuần 2:** Quyết định chuẩn ORM/Migration (Prisma/TypeORM vs JPA/Flyway), chuẩn WebSocket/SSE, cấu trúc thư mục mã nguồn và độ đồng bộ ngôn ngữ giữa Frontend–Backend.
- **Các lựa chọn cần chốt:**
  1. **Backend:**
     - [X] **NestJS (TypeScript)** *(Đề xuất nếu muốn đồng bộ 100% TypeScript với React/Next.js, nhẹ, phát triển nhanh Socket.IO + Redis + Prisma/TypeORM, dễ viết kịch bản test)*
     - [ ] **Spring Boot (Java)** *(Đề xuất nếu bạn đã mạnh Java/JPA/Spring Security/STOMP và muốn định hướng thực tập doanh nghiệp Java)*
  2. **Frontend:**
     - [X] **React (Vite) + Tailwind CSS** *(Đề xuất cho GR2: kiến trúc SPA gọn nhẹ, khởi chạy Docker nhanh, tập trung toàn lực vào lưới lịch realtime và đồng bộ state)*
     - [ ] **Next.js (App Router) + Tailwind CSS** *(Phù hợp nếu muốn tận dụng SSR/SEO cho trang tìm kiếm sân ngay từ GR2)*
  3. **Kênh cập nhật lịch thời gian thực (Realtime):**
     - [X] **WebSocket (Socket.IO / STOMP)** *(Đề xuất: 2 chiều, dễ chia room theo `venue:date`, sẵn sàng mở rộng Chat nhóm ở ĐATN)*
     - [ ] **SSE (Server-Sent Events)** *(Đơn giản hơn, chạy trên HTTP thuần 1 chiều server -> client, đủ cho cập nhật lưới lịch GR2)*
- **Ghi chú thêm:** `chủ yếu dùng .css chứ không dùng nhiều tailwind`

---

### Q4. Mối liên hệ giữa Kèo ghép (Matchmaking) và Đơn đặt sân
- **Liên kết SRS:** `BR-14`, `BR-17`, Use Case lõi 4 (`UC-16`..`UC-19`)
- **Tác động tới Tuần 2:** Quyết định cột `booking_id` trong bảng `match_posts` là `NOT NULL` (bắt buộc) hay `NULLABLE` (tùy chọn), cùng phạm vi kiểm thử luồng đồng bộ huỷ kèo.
- **Các phương án:**
  - **Phương án A *(Đề xuất — Đang áp dụng trong SRS)*:** Kèo **bắt buộc gắn với 1 đơn đặt sân đã `CONFIRMED`** trên SportSlot (`booking_id NOT NULL`).
    - *Ưu điểm:* Đảm bảo 100% có sân thật, không phát sinh tin rác; thông tin sân/giờ chuẩn xác; thể hiện rõ giá trị tích hợp chặt giữa Đặt sân và Ghép kèo (tự động huỷ kèo khi đơn bị huỷ).
    - *Nhược điểm:* Người chơi đã tự đặt sân ngoài hệ thống không thể lên SportSlot đăng kèo tự do.
  - **Phương án B:** Cho phép cả **2 loại kèo**: kèo gắn đơn `CONFIRMED` (`booking_id` có giá trị — gắn nhãn "Đã xác thực sân") và kèo tự do (`booking_id = NULL`, chủ kèo tự nhập tên sân, địa chỉ, khung giờ).
    - *Ưu điểm:* Linh hoạt hơn cho người dùng ngoài hệ thống.
    - *Nhược điểm:* Tăng thêm trường nhập liệu, kiểm tra lọc địa điểm/giờ rời rạc và cần xử lý tách biệt hai luồng trong giao diện & CSDL.
- **Quyết định chốt của bạn:**
  - [X] Phương án A (Bắt buộc gắn đơn đã `CONFIRMED`)
  - [ ] Phương án B (Hỗ trợ cả kèo gắn đơn `CONFIRMED` và kèo tự do)
  - **Ghi chú thêm:** `...`

---

### Q5. Chính sách huỷ đặt sân & Phạm vi xử lý Chủ sân huỷ đơn bất khả kháng
- **Liên kết SRS:** `BR-10`, `UC-12`, Use Case lõi 3
- **Tác động tới Tuần 2:** Quyết định thêm/không thêm cột `cancellation_cutoff_hours` trong bảng `venues` và thêm/không thêm nhánh chuyển trạng thái `CONFIRMED` -> `CANCELLED` bởi tác nhân `OWNER` trong State Machine.
- **Các lựa chọn cần chốt:**
  1. **Mốc thời gian cho phép Người chơi tự huỷ đơn `CONFIRMED`:**
     - [X] Cố định toàn hệ thống **trước giờ chơi 2 giờ** *(Đề xuất cho GR2 — đơn giản, rõ ràng, dễ kiểm thử)*
     - [ ] Cố định toàn hệ thống **trước giờ chơi 4 giờ**
     - [ ] Cho phép từng Chủ sân cấu hình riêng trên cơ sở (mặc định 2 giờ)
  2. **Luồng Chủ sân huỷ đơn `CONFIRMED` do sự cố bất khả kháng (mất điện, mưa dột, hỏng sân đột xuất):**
     - [X] **Bổ sung ngay ở GR2:** Cho phép `OWNER` huỷ đơn `CONFIRMED` trước giờ chơi kèm lý do bắt buộc (không tính `NO_SHOW` cho người chơi, tự huỷ kèo gắn kèm nếu có).
     - [ ] **Chưa cần ở GR2** (chuyển sang ĐATN gắn cùng luồng bồi hoàn cọc VietQR; ở GR2 chủ sân liên hệ trực tiếp người chơi).
- **Ghi chú thêm:** `...`

---

### Bảng tóm tắt chốt nhanh (Đã xác nhận cho Tuần 2)

| Câu hỏi | Phương án đã chốt | Trạng thái |
| :---: | :--- | :---: |
| **Q1** (Độ dài slot) | Phương án A — 1 slot cơ sở = **30 phút** (tối thiểu 2 slot = 60 phút, tối đa 8 slot = 4 giờ) | **Đã chốt** |
| **Q2** (`HOLD` & Chờ duyệt) | Phương án A — `HOLD` = **5 phút** (`300s`); Chờ duyệt tối đa **30 phút** (`min(submitted_at + 30p, play_start_time - 15p)`), cấu hình qua `.env` | **Đã chốt** |
| **Q3** (Tech Stack & Realtime) | **Backend:** NestJS (TypeScript) + PostgreSQL + Redis + **Socket.IO** · **Frontend:** React (Vite, TypeScript) + **CSS thuần / CSS Modules (`.css`)**, không phụ thuộc Tailwind CSS | **Đã chốt** |
| **Q4** (Ràng buộc Ghép kèo) | Phương án A — Kèo bắt buộc gắn với 1 đơn đặt sân đã `CONFIRMED` (`booking_id NOT NULL`), tự động huỷ kèo khi đơn gốc bị huỷ | **Đã chốt** |
| **Q5** (Chính sách huỷ sân) | Người chơi tự huỷ cố định toàn hệ thống **trước giờ chơi 2 giờ**; **bổ sung ngay ở GR2** luồng Chủ sân huỷ đơn `CONFIRMED` trước giờ chơi do sự cố bất khả kháng (bắt buộc `cancel_reason`, không tính `NO_SHOW`, tự huỷ kèo gắn kèm) | **Đã chốt** |
