import { Injectable, Logger } from '@nestjs/common';

/**
 * Currency conversion via open.er-api.com (free, no API key).
 */
@Injectable()
export class CurrencyService {
  private readonly logger = new Logger(CurrencyService.name);

  async convert(amount: number, from = 'USD', to = 'VND') {
    try {
      const res = await fetch(`https://open.er-api.com/v6/latest/${from.toUpperCase()}`);
      if (!res.ok) throw new Error(`er-api ${res.status}`);
      const data: any = await res.json();
      const rate = data?.rates?.[to.toUpperCase()];
      if (!rate) return { error: `no rate for ${to}` };
      return {
        from: from.toUpperCase(),
        to: to.toUpperCase(),
        amount,
        rate,
        converted: Math.round(amount * rate * 100) / 100,
        // Data-freshness metadata (P0 + R5): source, recency and expiry.
        source: 'open.er-api.com',
        fetchedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        status: 'live' as const,
      };
    } catch (e) {
      this.logger.warn(`Currency convert failed: ${(e as Error).message}`);
      return { error: (e as Error).message, status: 'unknown' as const };
    }
  }
}
