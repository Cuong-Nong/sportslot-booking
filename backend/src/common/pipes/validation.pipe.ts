import { UnprocessableEntityException, ValidationError, ValidationPipe } from '@nestjs/common';
import { ERROR_CODES } from '../constants/error-codes';

function flattenValidationErrors(
  errors: ValidationError[],
  parentPath = '',
): Record<string, string> {
  const result: Record<string, string> = {};

  for (const error of errors) {
    const fieldPath = parentPath ? `${parentPath}.${error.property}` : error.property;
    if (error.constraints) {
      result[fieldPath] = Object.values(error.constraints).join('; ');
    }
    if (error.children && error.children.length > 0) {
      Object.assign(result, flattenValidationErrors(error.children, fieldPath));
    }
  }

  return result;
}

export function createGlobalValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: {
      enableImplicitConversion: true,
    },
    exceptionFactory: (errors: ValidationError[]) => {
      const fieldErrors = flattenValidationErrors(errors);
      return new UnprocessableEntityException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'Dữ liệu yêu cầu không hợp lệ.',
        details: {
          field_errors: fieldErrors,
        },
      });
    },
  });
}
