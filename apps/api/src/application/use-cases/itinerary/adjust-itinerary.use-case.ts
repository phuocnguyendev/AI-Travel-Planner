import { Injectable, BadRequestException } from '@nestjs/common';
import { GeminiService } from '../../../infrastructure/external/gemini/gemini.service';

// Preset preference commands → natural-language instructions for the model.
const PRESETS: Record<string, string> = {
  more_food: 'Thêm nhiều trải nghiệm ẩm thực, quán ăn địa phương và món đặc sản.',
  more_sightseeing: 'Thêm nhiều điểm tham quan, thắng cảnh; giảm thời gian nghỉ.',
  less_walking: 'Giảm đi bộ: gom các điểm gần nhau, ưu tiên di chuyển ngắn, thêm nghỉ ngơi.',
  cheaper: 'Giảm chi phí: chọn địa điểm/món ăn rẻ hơn, hoạt động miễn phí, hạ estimatedCost.',
};

export interface AdjustItineraryInput {
  days: any[];
  command?: string; // one of PRESETS keys
  instruction?: string; // free-text alternative
}

@Injectable()
export class AdjustItineraryUseCase {
  constructor(private gemini: GeminiService) {}

  async execute(input: AdjustItineraryInput) {
    if (!input.days?.length) throw new BadRequestException('days is required');
    const instruction = input.instruction || (input.command ? PRESETS[input.command] : undefined);
    if (!instruction) throw new BadRequestException('command or instruction is required');

    const result = await this.gemini.adjustItinerary(input.days, instruction);
    return { days: result.days || result, appliedInstruction: instruction };
  }
}
