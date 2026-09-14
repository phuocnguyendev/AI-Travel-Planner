import { Injectable, BadRequestException } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';

@Injectable()
export class ExtractConstraintsUseCase {
  constructor(private gemini: GeminiService) {}

  async execute(text: string) {
    if (!text?.trim()) throw new BadRequestException('text is required');
    const constraints = await this.gemini.extractConstraints(text);
    return { constraints };
  }
}
