import { NavLink, Outlet } from 'react-router-dom';
import styles from './AppLayout.module.css';

interface NavItem {
  to: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Trang chủ' },
  { to: '/venues', label: 'Tìm sân' },
  { to: '/matches', label: 'Ghép kèo' },
  { to: '/my-bookings', label: 'Player: Lịch đặt' },
  { to: '/owner/bookings', label: 'Owner: Đơn đặt' },
  { to: '/admin/venues', label: 'Admin: Duyệt sân' },
  { to: '/login', label: 'Đăng nhập' },
];

export function AppLayout() {
  return (
    <div className={styles.shell}>
      <header className={styles.navbar}>
        <div className={`container ${styles.navInner}`}>
          <NavLink to="/" className={styles.brand}>
            <span>SportSlot</span>
            <span className={styles.brandBadge}>GR2 Skeleton</span>
          </NavLink>

          <nav className={styles.navLinks} aria-label="Điều hướng chính">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  isActive
                    ? `${styles.navLink} ${styles.navLinkActive}`
                    : styles.navLink
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className={styles.main}>
        <div className="container">
          <Outlet />
        </div>
      </main>

      <footer className={styles.footer}>
        <div className={`container ${styles.footerInner}`}>
          <span>SportSlot — Đặt sân cầu lông &amp; Ghép kèo thời gian thực (GR2)</span>
          <span>React (Vite + CSS Modules) · NestJS · PostgreSQL 16 · Redis 7 · Socket.IO</span>
        </div>
      </footer>
    </div>
  );
}
