import { Link } from 'react-router-dom';
import { HealthBanner } from '../components/HealthBanner/HealthBanner';
import styles from './HomePage.module.css';

interface RoleGroup {
  title: string;
  routes: Array<{ label: string; path: string }>;
}

const SITEMAP_GROUPS: RoleGroup[] = [
  {
    title: 'Public (Khách & Mọi vai trò)',
    routes: [
      { label: 'Tìm kiếm & Lọc sân', path: '/venues' },
      { label: 'Chi tiết & Lưới lịch 30p', path: '/venues/demo-venue' },
      { label: 'Danh sách kèo mở', path: '/matches' },
      { label: 'Đăng nhập', path: '/login' },
      { label: 'Đăng ký', path: '/register' },
    ],
  },
  {
    title: 'Player (Người chơi)',
    routes: [
      { label: 'Lịch đặt của tôi', path: '/my-bookings' },
      { label: 'Kèo của tôi & Duyệt thành viên', path: '/my-matches' },
      { label: 'Hồ sơ & Lịch sử No-show', path: '/profile' },
    ],
  },
  {
    title: 'Owner (Chủ sân)',
    routes: [
      { label: 'Danh sách cơ sở của tôi', path: '/owner/venues' },
      { label: 'Quản lý sân, giờ mở & bảng giá', path: '/owner/venues/demo-venue/manage' },
      { label: 'Quản lý đơn đặt sân', path: '/owner/bookings' },
    ],
  },
  {
    title: 'Admin (Quản trị viên)',
    routes: [
      { label: 'Kiểm duyệt cơ sở chờ duyệt', path: '/admin/venues' },
      { label: 'Quản lý tài khoản', path: '/admin/users' },
    ],
  },
];

export function HomePage() {
  return (
    <div className={styles.stack}>
      <HealthBanner />

      <section className={styles.hero}>
        <h1 className={styles.title}>Khung dự án SportSlot (Tuần 3 — WBS-1.7)</h1>
        <p className={styles.subtitle}>
          Hạ tầng Monorepo đã sẵn sàng: NestJS + Prisma + PostgreSQL 16 + Redis 7 + Socket.IO ở
          Backend và React (Vite, TypeScript) + CSS Modules (không dùng Tailwind CSS) ở Frontend.
          Các màn hình nghiệp vụ sẽ được hiện thực hóa từ Tuần 4 trở đi.
        </p>
      </section>

      <section>
        <h2 className={styles.sectionTitle}>
          Kiểm chứng Design Tokens — 5 trạng thái ô lịch 30 phút (tokens.css)
        </h2>
        <div className={styles.swatchGrid}>
          <div className={`${styles.swatchCard} ${styles.swatchAvailable}`}>Trống (AVAILABLE)</div>
          <div className={`${styles.swatchCard} ${styles.swatchSelected}`}>Đang chọn (SELECTED)</div>
          <div className={`${styles.swatchCard} ${styles.swatchHeld}`}>Đang giữ (HELD 5p)</div>
          <div className={`${styles.swatchCard} ${styles.swatchBooked}`}>Đã đặt (BOOKED)</div>
          <div className={`${styles.swatchCard} ${styles.swatchClosed}`}>Đóng cửa (CLOSED)</div>
        </div>
      </section>

      <section>
        <h2 className={styles.sectionTitle}>Sitemap kiểm chứng điều hướng 4 nhóm vai trò</h2>
        <div className={styles.sitemapGrid}>
          {SITEMAP_GROUPS.map((group) => (
            <div key={group.title} className={styles.roleCard}>
              <h3 className={styles.roleHeader}>{group.title}</h3>
              <ul className={styles.routeList}>
                {group.routes.map((route) => (
                  <li key={route.path}>
                    <Link to={route.path} className={styles.routeLink}>
                      <span>{route.label}</span>
                      <span className={styles.routePath}>{route.path}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
