import { ReactElement } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/Layout/AppLayout';
import { HomePage } from '../pages/HomePage';
import { PlaceholderPage } from '../pages/PlaceholderPage';

type AllowedRole = 'PLAYER' | 'OWNER' | 'ADMIN';

interface ProtectedRouteProps {
  allowedRoles: AllowedRole[];
  children: ReactElement;
}

/**
 * Khung Route Guard phân quyền theo Sitemap docs/05-wireframes-and-ux-flows.md.
 * Tạm thời cho phép đi qua ở Tuần 3 để kiểm chứng điều hướng; sẽ kích hoạt kiểm tra JWT/RBAC ở Tuần 4.
 */
function ProtectedRoute({ allowedRoles: _allowedRoles, children }: ProtectedRouteProps) {
  // TODO (Tuần 4): Kiểm tra Access Token + user.role thuộc allowedRoles, chuyển hướng /login hoặc /forbidden
  return children;
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          {/* Public Routes */}
          <Route path="/" element={<HomePage />} />
          <Route
            path="/venues"
            element={
              <PlaceholderPage
                title="Tìm kiếm & Lọc sân cầu lông"
                roleScope="PUBLIC"
                description="Màn hình 1 theo docs/05-wireframes-and-ux-flows.md: lọc theo quận/huyện, khoảng giá, tiện ích và phân trang."
                plannedWeek="Tuần 4"
              />
            }
          />
          <Route
            path="/venues/:venueId"
            element={
              <PlaceholderPage
                title="Chi tiết cơ sở & Lưới lịch 30 phút Realtime"
                roleScope="PUBLIC"
                description="Màn hình 2: ma trận ~34 cột slot 30p (sticky cột tên sân), chọn 2–8 ô liền nhau, Sticky Footer & đếm ngược HOLD 5:00 qua Socket.IO /schedule."
                plannedWeek="Tuần 5"
              />
            }
          />
          <Route
            path="/matches"
            element={
              <PlaceholderPage
                title="Danh sách kèo ghép đang mở"
                roleScope="PUBLIC"
                description="Màn hình 5: lọc kèo gắn đơn CONFIRMED, gửi yêu cầu xin tham gia và mở Modal tạo kèo."
                plannedWeek="Tuần 6"
              />
            }
          />
          <Route
            path="/matches/:matchId"
            element={
              <PlaceholderPage
                title="Chi tiết kèo ghép"
                roleScope="PUBLIC"
                description="Xem thông tin sân/giờ xác thực, thành viên đã duyệt và danh sách yêu cầu."
                plannedWeek="Tuần 6"
              />
            }
          />
          <Route
            path="/login"
            element={
              <PlaceholderPage
                title="Đăng nhập tài khoản"
                roleScope="PUBLIC"
                description="Biểu mẫu đăng nhập JWT (Access Token 15 phút + Refresh Token 7 ngày)."
                plannedWeek="Tuần 4"
              />
            }
          />
          <Route
            path="/register"
            element={
              <PlaceholderPage
                title="Đăng ký tài khoản mới"
                roleScope="PUBLIC"
                description="Đăng ký tài khoản vai trò PLAYER hoặc OWNER."
                plannedWeek="Tuần 4"
              />
            }
          />
          <Route
            path="/forbidden"
            element={
              <PlaceholderPage
                title="403 — Không có quyền truy cập"
                roleScope="PUBLIC"
                description="Trang thông báo khi người dùng truy cập route ngoài vai trò được phép."
                plannedWeek="Tuần 4"
              />
            }
          />

          {/* Player Routes */}
          <Route
            path="/my-bookings"
            element={
              <ProtectedRoute allowedRoles={['PLAYER']}>
                <PlaceholderPage
                  title="Lịch đặt sân của tôi"
                  roleScope="PLAYER"
                  description="Theo dõi trạng thái 8 bước của đơn đặt sân và huỷ đơn hợp lệ trước giờ chơi >= 2 giờ."
                  plannedWeek="Tuần 5"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/my-matches"
            element={
              <ProtectedRoute allowedRoles={['PLAYER']}>
                <PlaceholderPage
                  title="Kèo của tôi & Duyệt thành viên"
                  roleScope="PLAYER"
                  description="Chủ kèo duyệt/từ chối người xin tham gia (SELECT FOR UPDATE), tự đóng FULL khi đủ người."
                  plannedWeek="Tuần 6"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute allowedRoles={['PLAYER']}>
                <PlaceholderPage
                  title="Hồ sơ cá nhân & Lịch sử No-show"
                  roleScope="PLAYER"
                  description="Cập nhật hồ sơ, trình độ và theo dõi số lần no_show_count."
                  plannedWeek="Tuần 4"
                />
              </ProtectedRoute>
            }
          />

          {/* Owner Routes */}
          <Route
            path="/owner/venues"
            element={
              <ProtectedRoute allowedRoles={['OWNER']}>
                <PlaceholderPage
                  title="Danh sách cơ sở của Chủ sân"
                  roleScope="OWNER"
                  description="Tạo mới cơ sở (PENDING_APPROVAL) và truy cập quản trị từng cơ sở."
                  plannedWeek="Tuần 4"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/venues/:venueId/manage"
            element={
              <ProtectedRoute allowedRoles={['OWNER']}>
                <PlaceholderPage
                  title="Quản lý cơ sở, sân con, giờ mở cửa & bảng giá"
                  roleScope="OWNER"
                  description="Màn hình 3: cấu hình auto_confirm, sân con, giờ mở cửa 30 phút và bảng giá phủ kín 100%."
                  plannedWeek="Tuần 4"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/owner/bookings"
            element={
              <ProtectedRoute allowedRoles={['OWNER']}>
                <PlaceholderPage
                  title="Quản lý đơn đặt sân (Chủ sân)"
                  roleScope="OWNER"
                  description="Màn hình 4: tab Chờ xác nhận có đếm ngược confirm_expires_at, Huỷ sự cố bắt buộc lý do, Hoàn thành (PAID_AT_VENUE) và No-show."
                  plannedWeek="Tuần 5"
                />
              </ProtectedRoute>
            }
          />

          {/* Admin Routes */}
          <Route
            path="/admin/venues"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <PlaceholderPage
                  title="Kiểm duyệt cơ sở chờ duyệt"
                  roleScope="ADMIN"
                  description="Màn hình 6: xem chi tiết và phê duyệt/từ chối các cơ sở PENDING_APPROVAL."
                  plannedWeek="Tuần 4"
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <PlaceholderPage
                  title="Quản lý tài khoản người dùng"
                  roleScope="ADMIN"
                  description="Lọc tài khoản theo vai trò và khoá/mở khoá tài khoản vi phạm."
                  plannedWeek="Tuần 4"
                />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
