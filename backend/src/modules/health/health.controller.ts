import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({
    summary: 'Kiểm tra tình trạng kết nối PostgreSQL & Redis',
    description:
      'Luôn kiểm tra PostgreSQL (`SELECT 1`). Với Redis: trả `up` nếu bật và `PING` thành công, `disabled` nếu `REDIS_ENABLED=false`, `down` nếu bật nhưng mất kết nối.',
  })
  @ApiResponse({
    status: 200,
    description: 'PostgreSQL sẵn sàng (`up`) và Redis đang `up` hoặc `disabled`.',
  })
  @ApiResponse({
    status: 503,
    description: 'PostgreSQL `down` hoặc Redis đang bật (`REDIS_ENABLED=true`) nhưng `down`.',
  })
  async getHealth(@Res() res: Response): Promise<void> {
    const result = await this.healthService.check();
    const statusCode =
      result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;
    res.status(statusCode).json(result);
  }
}
