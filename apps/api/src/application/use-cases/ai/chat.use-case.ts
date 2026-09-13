import { Injectable } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';

@Injectable()
export class ChatUseCase {
  constructor(private geminiService: GeminiService) {}

  async execute(message: string, history: { role: string; content: string }[] = []) {
    return this.geminiService.chat(message, history);
  }

  executeStream(message: string, history: { role: string; content: string }[] = []) {
    return this.geminiService.chatStream(message, history);
  }
}
