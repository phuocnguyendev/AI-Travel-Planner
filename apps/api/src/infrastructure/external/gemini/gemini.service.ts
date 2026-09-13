import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';

@Injectable()
export class GeminiService {
  private genAI: GoogleGenerativeAI;
  private readonly logger = new Logger(GeminiService.name);

  constructor(private configService: ConfigService) {
    this.genAI = new GoogleGenerativeAI(
      this.configService.get('GOOGLE_API_KEY') || '',
    );
  }

  getGenerativeModel(modelName: string) {
    return this.genAI.getGenerativeModel({ model: modelName });
  }

  async getEmbedding(text: string): Promise<number[] | null> {
    try {
      const apiKey = this.configService.get('GOOGLE_API_KEY');
      if (!apiKey) {
        this.logger.warn('GOOGLE_API_KEY not set — using text search fallback');
        return null;
      }
      const model = this.genAI.getGenerativeModel({ model: 'text-embedding-004' });
      const result = await model.embedContent(text);
      return result.embedding.values;
    } catch {
      this.logger.warn('Embedding API failed, using fallback text search');
      return null;
    }
  }

  async generateItinerary(dto: {
    destination: string;
    days: number;
    budget?: number;
    interests?: string[];
    travelStyle?: string;
    groupSize?: number;
    specialRequirements?: string;
    tripId?: string;
  }) {
    const prompt = `Bạn là chuyên gia tư vấn du lịch Việt Nam. Hãy tạo lịch trình du lịch chi tiết.

THÔNG TIN CHUYẾN ĐI:
- Điểm đến: ${dto.destination}
- Số ngày: ${dto.days} ngày
- Ngân sách: ${dto.budget ? `${dto.budget.toLocaleString('vi-VN')} VNĐ` : 'Không giới hạn'}
- Sở thích: ${dto.interests?.join(', ') || 'Không có yêu cầu đặc biệt'}
- Phong cách du lịch: ${dto.travelStyle || 'Cân bằng'}
- Số người: ${dto.groupSize || 1}
- Yêu cầu đặc biệt: ${dto.specialRequirements || 'Không có'}

Hãy tạo lịch trình CHI TIẾT theo format JSON sau (KHÔNG thêm text ngoài JSON, không dùng markdown code block):

{
  "summary": "Tóm tắt chuyến đi ngắn gọn",
  "totalEstimatedCost": 5000000,
  "highlights": ["điểm nổi bật 1", "điểm nổi bật 2"],
  "tips": ["mẹo du lịch 1", "mẹo du lịch 2"],
  "days": [
    {
      "day": 1,
      "title": "Tiêu đề ngày",
      "theme": "Chủ đề của ngày",
      "items": [
        {
          "time": "08:00",
          "type": "breakfast",
          "name": "Tên địa điểm",
          "description": "Mô tả chi tiết",
          "duration": 60,
          "estimatedCost": 100000,
          "address": "Địa chỉ",
          "tips": "Lưu ý"
        }
      ]
    }
  ]
}

Đảm bảo: mỗi ngày 5-8 hoạt động, bao gồm bữa ăn, chỗ nghỉ, chi phí thực tế.`;

    this.logger.log(`Generating itinerary for ${dto.destination}, ${dto.days} days`);

    const model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    const result = await model.generateContent(prompt);
    const text = result.response.text();

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Could not parse itinerary JSON');

    return JSON.parse(jsonMatch[0]);
  }

  /** Streams a chat reply chunk-by-chunk (for SSE / token-by-token UI). */
  async *chatStream(message: string, history: { role: string; content: string }[] = []): AsyncGenerator<string> {
    const model = this.genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      systemInstruction: 'Bạn là trợ lý du lịch AI chuyên về Việt Nam. Trả lời bằng tiếng Việt, thân thiện và hữu ích.',
    });

    const chat = model.startChat({
      history: history.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
    });

    const result = await chat.sendMessageStream(message);
    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) yield text;
    }
  }

  async chat(message: string, history: { role: string; content: string }[] = []) {
    const model = this.genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      systemInstruction: 'Bạn là trợ lý du lịch AI chuyên về Việt Nam. Trả lời bằng tiếng Việt, thân thiện và hữu ích.',
    });

    const chat = model.startChat({
      history: history.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      })),
    });

    const result = await chat.sendMessage(message);
    return { message: result.response.text() };
  }

  async suggestTrips(destinations: any[], preferences: { interests: string[]; budget?: number; days?: number; groupSize?: number }) {
    const destList = destinations
      .map((d) => `- ${d.name} (${d.province || d.region}): ${d.description || ''}`)
      .join('\n');

    const prompt = `Người dùng muốn: "${preferences.interests.join(', ')}"
Ngân sách: ${preferences.budget ? `${preferences.budget.toLocaleString('vi-VN')} VNĐ` : 'Không giới hạn'}
Số ngày: ${preferences.days || 'Linh hoạt'}
Số người: ${preferences.groupSize || 1}

Các điểm đến phù hợp tìm được:
${destList}

Hãy gợi ý 3 chuyến đi cụ thể dưới dạng JSON (KHÔNG dùng markdown code block):
{
  "suggestions": [
    {
      "title": "Tên chuyến đi",
      "destination": "Tên điểm đến",
      "days": 3,
      "reason": "Lý do phù hợp",
      "highlights": ["điểm 1", "điểm 2"],
      "estimatedBudget": 5000000
    }
  ]
}`;

    const model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
    const result = await model.generateContent(prompt);
    const text = result.response.text();

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return { suggestions: [], destinations };

    try {
      const parsed = JSON.parse(jsonMatch[0]);
      return { ...parsed, destinations };
    } catch {
      return { suggestions: [], destinations };
    }
  }
}
