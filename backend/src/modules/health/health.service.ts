import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { RedisPingResult, RedisService } from '../../infrastructure/redis/redis.service';

export interface DatabaseProbeResult {
  status: 'up' | 'down';
  latencyMs: number;
  error?: string;
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded';
  serverTime: string;
  database: 'up' | 'down';
  redis: 'up' | 'disabled' | 'down';
  services: {
    database: DatabaseProbeResult;
    redis: RedisPingResult;
  };
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async check(): Promise<HealthCheckResponse> {
    const [database, redis] = await Promise.all([
      this.prisma.ping(),
      this.redis.ping(),
    ]);

    const isRedisHealthyOrDisabled =
      redis.status === 'up' || redis.status === 'disabled';
    const isHealthy = database.status === 'up' && isRedisHealthyOrDisabled;

    return {
      status: isHealthy ? 'ok' : 'degraded',
      serverTime: new Date().toISOString(),
      database: database.status,
      redis: redis.status,
      services: {
        database,
        redis,
      },
    };
  }
}
