import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL, fetchHealthStatus, HealthResponse } from '../../lib/apiClient';
import styles from './HealthBanner.module.css';

type BannerState = 'loading' | 'ok' | 'degraded' | 'error';

export function HealthBanner() {
  const [state, setState] = useState<BannerState>('loading');
  const [data, setData] = useState<HealthResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setState('loading');
    setErrorMessage(null);
    try {
      const result = await fetchHealthStatus();
      setData(result);
      setState(result.status === 'ok' ? 'ok' : 'degraded');
    } catch (error) {
      setData(null);
      setState('error');
      setErrorMessage(
        error instanceof Error ? error.message : 'Không thể kết nối Backend API',
      );
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const badgeLabel =
    state === 'loading'
      ? 'Đang kiểm tra /api/v1/health...'
      : state === 'ok'
        ? 'Hệ thống sẵn sàng (OK)'
        : state === 'degraded'
          ? 'Dịch vụ hạ tầng bị gián đoạn'
          : 'Mất kết nối Backend';

  const redisStatus = data?.services.redis.status ?? data?.redis;

  return (
    <section className={styles.bar} aria-label="Trạng thái kết nối hạ tầng">
      <div className={styles.left}>
        <span className={styles.badge} data-state={state}>
          {badgeLabel}
        </span>

        {data ? (
          <div className={styles.probes}>
            <span className={styles.probeItem}>
              <span className={styles.dot} data-status={data.services.database.status} />
              PostgreSQL: <strong>{data.services.database.status.toUpperCase()}</strong> (
              {data.services.database.latencyMs}ms)
            </span>
            <span className={styles.probeItem}>
              <span className={styles.dot} data-status={redisStatus} />
              Redis:{' '}
              <strong>
                {redisStatus === 'disabled'
                  ? 'DISABLED'
                  : (redisStatus ?? 'down').toUpperCase()}
              </strong>
              {redisStatus === 'disabled'
                ? ' (PG-only)'
                : ` (${data.services.redis.latencyMs}ms)`}
            </span>
          </div>
        ) : errorMessage ? (
          <span className={styles.meta}>
            API: {API_BASE_URL}/health — {errorMessage}
          </span>
        ) : null}
      </div>

      <div className={styles.right}>
        {data?.serverTime ? (
          <span className={`${styles.meta} tabularNums`}>
            serverTime: {data.serverTime}
          </span>
        ) : null}
        <button
          type="button"
          className={styles.refreshBtn}
          onClick={() => void loadHealth()}
          disabled={state === 'loading'}
        >
          Kiểm tra lại
        </button>
      </div>
    </section>
  );
}
