import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  onModuleInit(): void {
    // Kết nối bất đồng bộ để không chặn NestJS lắng nghe HTTP khi DB đang khởi chạy
    void this.$connect()
      .then(() => {
        this.logger.log('Connected to PostgreSQL via Prisma');
      })
      .catch((error: unknown) => {
        this.logger.warn(
          `Initial PostgreSQL connection failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  async ping(): Promise<{ status: 'up' | 'down'; latencyMs: number; error?: string }> {
    const startedAt = Date.now();
    try {
      await Promise.race([
        this.$queryRaw`SELECT 1`,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('PostgreSQL SELECT 1 timed out after 2000ms')), 2000),
        ),
      ]);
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
