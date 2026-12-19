import { Link, useLocation } from 'react-router-dom';
import styles from './PlaceholderPage.module.css';

interface PlaceholderPageProps {
  title: string;
  roleScope: 'PUBLIC' | 'PLAYER' | 'OWNER' | 'ADMIN';
  description: string;
  plannedWeek: string;
}

export function PlaceholderPage({
  title,
  roleScope,
  description,
  plannedWeek,
}: PlaceholderPageProps) {
  const location = useLocation();

  return (
    <section className={styles.card}>
      <div className={styles.metaRow}>
        <span className={styles.roleBadge}>Phạm vi: {roleScope}</span>
        <span className={styles.pathTag}>{location.pathname}</span>
        <span className={styles.pathTag}>Kế hoạch: {plannedWeek}</span>
      </div>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.description}>{description}</p>
      <Link to="/" className={styles.backLink}>
        ← Quay lại Trang chủ kiểm chứng hạ tầng
      </Link>
    </section>
  );
}
