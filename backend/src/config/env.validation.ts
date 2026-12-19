import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),

  // Database (PostgreSQL 16 — Single Source of Truth)
  DATABASE_URL: Joi.string().uri({ scheme: ['postgresql', 'postgres'] }).required(),

  // Redis 7 (Tùy chọn khi chạy local: mặc định false; Docker Compose ghi đè thành true)
  REDIS_ENABLED: Joi.boolean().default(false),
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().port().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),

  // JWT
  JWT_ACCESS_SECRET: Joi.string().min(16).required(),
  JWT_REFRESH_SECRET: Joi.string().min(16).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),

  // Tham số nghiệp vụ đã chốt (Q2, Q5 — docs/03-state-machine-and-concurrency.md)
  BOOKING_HOLD_TTL_SECONDS: Joi.number().integer().min(10).default(300),
  OWNER_CONFIRM_TTL_SECONDS: Joi.number().integer().min(10).default(1800),
  BOOKING_CANCEL_CUTOFF_HOURS: Joi.number().integer().min(0).default(2),
  BOOKING_MIN_LEAD_TIME_MINUTES: Joi.number().integer().min(0).default(15),
  BOOKING_EXPIRY_CRON_SECONDS: Joi.number().integer().min(5).default(15),
  NO_SHOW_GRACE_PERIOD_MINUTES: Joi.number().integer().min(0).default(15),
  CHECKIN_WINDOW_AFTER_END_HOURS: Joi.number().integer().min(1).default(24),

  // CORS
  CORS_ORIGIN: Joi.string().default('http://localhost:5173'),
});
