export interface AppConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  redis: {
    enabled: boolean;
    host: string;
    port: number;
    password?: string;
  };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessExpiresIn: string;
    refreshExpiresIn: string;
  };
  booking: {
    holdTtlSeconds: number;
    ownerConfirmTtlSeconds: number;
    cancelCutoffHours: number;
    minLeadTimeMinutes: number;
    expiryCronSeconds: number;
    noShowGracePeriodMinutes: number;
    checkinWindowAfterEndHours: number;
  };
  corsOrigins: string[];
}

export const appConfig = (): { app: AppConfig } => ({
  app: {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: parseInt(process.env.PORT ?? '3000', 10),
    databaseUrl: process.env.DATABASE_URL ?? '',
    redis: {
      enabled: (process.env.REDIS_ENABLED ?? 'false').toLowerCase() === 'true',
      host: process.env.REDIS_HOST ?? 'localhost',
      port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
      password: process.env.REDIS_PASSWORD || undefined,
    },
    jwt: {
      accessSecret: process.env.JWT_ACCESS_SECRET ?? '',
      refreshSecret: process.env.JWT_REFRESH_SECRET ?? '',
      accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
      refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
    },
    booking: {
      holdTtlSeconds: parseInt(process.env.BOOKING_HOLD_TTL_SECONDS ?? '300', 10),
      ownerConfirmTtlSeconds: parseInt(process.env.OWNER_CONFIRM_TTL_SECONDS ?? '1800', 10),
      cancelCutoffHours: parseInt(process.env.BOOKING_CANCEL_CUTOFF_HOURS ?? '2', 10),
      minLeadTimeMinutes: parseInt(process.env.BOOKING_MIN_LEAD_TIME_MINUTES ?? '15', 10),
      expiryCronSeconds: parseInt(process.env.BOOKING_EXPIRY_CRON_SECONDS ?? '15', 10),
      noShowGracePeriodMinutes: parseInt(process.env.NO_SHOW_GRACE_PERIOD_MINUTES ?? '15', 10),
      checkinWindowAfterEndHours: parseInt(process.env.CHECKIN_WINDOW_AFTER_END_HOURS ?? '24', 10),
    },
    corsOrigins: (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  },
});
