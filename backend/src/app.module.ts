import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { appConfig } from './config/app.config';
import { envValidationSchema } from './config/env.validation';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { CourtsModule } from './modules/courts/courts.module';
import { HealthModule } from './modules/health/health.module';
import { MatchmakingModule } from './modules/matchmaking/matchmaking.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { UsersModule } from './modules/users/users.module';
import { VenuesModule } from './modules/venues/venues.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
      load: [appConfig],
      validationSchema: envValidationSchema,
      validationOptions: {
        abortEarly: false,
      },
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    RedisModule,
    HealthModule,

    // 9 Domain Modules (Skeleton — triển khai nghiệp vụ từ Tuần 4)
    AuthModule,
    UsersModule,
    VenuesModule,
    CourtsModule,
    PricingModule,
    BookingsModule,
    MatchmakingModule,
    RealtimeModule,
    AdminModule,
  ],
})
export class AppModule {}
