import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse = exception instanceof HttpException
      ? exception.getResponse()
      : null;

    let message = 'Internal server error';
    let errors: any[] = [];

    if (typeof exceptionResponse === 'string') {
      message = exceptionResponse;
    } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
      const res = exceptionResponse as any;
      message = res.message || message;
      if (Array.isArray(res.message)) {
        errors = res.message;
        message = 'Validation failed';
      }
    }

    if (status >= 500) {
      this.logger.error(`${request.method} ${request.url} — ${status}`, exception instanceof Error ? exception.stack : '');
    }

    response.status(status).json({
      success: false,
      message,
      errors,
      meta: {
        timestamp: new Date().toISOString(),
        statusCode: status,
        path: request.url,
      },
    });
  }
}
