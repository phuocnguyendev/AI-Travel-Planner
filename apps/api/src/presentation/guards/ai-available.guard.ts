import { Injectable, CanActivate, ServiceUnavailableException } from '@nestjs/common';
import { GeminiService } from '../../infrastructure/external/gemini/gemini.service';

/**
 * Fails AI endpoints with a clear 503 when the LLM provider is not configured,
 * instead of an opaque error (R2). Non-AI features (search, recommendations,
 * routing, saved itineraries) are unaffected — they never depend on this.
 */
@Injectable()
export class AiAvailableGuard implements CanActivate {
  constructor(private gemini: GeminiService) {}

  canActivate(): boolean {
    if (!this.gemini.isConfigured()) {
      throw new ServiceUnavailableException('Tính năng AI tạm thời không khả dụng (chưa cấu hình GOOGLE_API_KEY).');
    }
    return true;
  }
}
