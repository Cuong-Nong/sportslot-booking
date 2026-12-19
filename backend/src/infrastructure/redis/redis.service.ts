import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { AppConfig } from '../../config/app.config';

export interface RedisPingResult {
  status: 'up' | 'disabled' | 'down';
  latencyMs: number;
  error?: string;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly enabled: boolean;
  private readonly client: Redis | null;

  constructor(private readonly configService: ConfigService) {
    const appCfg = this.configService.get<AppConfig>('app')!;
    this.enabled = appCfg.redis.enabled;

    if (!this.enabled) {
      this.client = null;
      return;
    }

    this.client = new Redis({
      host: appCfg.redis.host,
      port: appCfg.redis.port,
      password: appCfg.redis.password,
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      retryStrategy: (times) => Math.min(times * 500, 5000),
    });

    this.client.on('ready', () => {
      this.logger.log('Connected to Redis');
    });

    this.client.on('error', (err: NodeJS.ErrnoException) => {
      const detail = err.message || err.code || String(err);
      this.logger.warn(`Redis client error: ${detail}`);
    });
  }

  onModuleInit(): void {
    if (!this.enabled || !this.client) {
      this.logger.warn(
        'Redis is disabled (REDIS_ENABLED=false). Running in PostgreSQL-only mode.',
      );
      return;
    }

    // Kết nối bất đồng bộ để không chặn khởi động NestJS nếu Redis container đang khởi chạy
    void this.client.connect().catch((error: unknown) => {
      this.logger.warn(
        `Initial Redis connection deferred: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.client) {
      return;
    }
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getClient(): Redis | null {
    return this.client;
  }

  // No-op safe helpers khi REDIS_ENABLED=false
  async get(key: string): Promise<string | null> {
    if (!this.client || this.client.status !== 'ready') {
      return null;
    }
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (!this.client || this.client.status !== 'ready') {
      return;
    }
    if (ttlSeconds && ttlSeconds > 0) {
      await this.client.set(key, value, 'EX', ttlSeconds);
      return;
    }
    await this.client.set(key, value);
  }

  async del(key: string): Promise<void> {
    if (!this.client || this.client.status !== 'ready') {
      return;
    }
    await this.client.del(key);
  }

  async ping(): Promise<RedisPingResult> {
    if (!this.enabled || !this.client) {
      return {
        status: 'disabled',
        latencyMs: 0,
      };
    }

    const startedAt = Date.now();
    try {
      if (this.client.status !== 'ready') {
        throw new Error(`Redis client not ready (status: ${this.client.status})`);
      }

      const response = await Promise.race([
        this.client.ping(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Redis PING timed out after 1500ms')), 1500),
        ),
      ]);

      if (response !== 'PONG') {
        throw new Error(`Unexpected Redis PING response: ${response}`);
      }

      return {
        status: 'up',
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      return {
        status: 'down',
        latencyMs: Date.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}
