'use client';
import { useState } from 'react';
import { Navbar } from '@/components/navbar';
import { useAgent } from '@/hooks/useAgent';

const TOOL_LABELS: Record<string, string> = {
  search_destinations: '🔎 Tìm điểm đến',
  get_weather: '🌦️ Thời tiết',
  optimize_route: '🧭 Tối ưu tuyến',
  plan_budget: '💰 Chia ngân sách',
  recommend_hotel: '🏨 Gợi ý khách sạn',
  generate_itinerary: '🗓️ Tạo lịch trình',
  currency_convert: '💱 Quy đổi tiền tệ',
};

const EXAMPLES = [
  'Lên kế hoạch 3 ngày ở Đà Nẵng, ngân sách 8 triệu cho 2 người, thích biển và ẩm thực.',
  'Gợi ý chuyến Đà Lạt 2 ngày, kiểm tra thời tiết và gợi ý khách sạn gần trung tâm.',
];

export default function AgentPage() {
  const [goal, setGoal] = useState('');
  const agent = useAgent();

  const run = () => { if (goal.trim()) agent.mutate(goal); };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50 py-10 px-6">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-3xl font-bold text-slate-800 mb-1">🧠 AI Travel Agent</h1>
          <p className="text-slate-400 mb-6">Một AI agent tự gọi các công cụ (tìm địa điểm · thời tiết · tối ưu tuyến · ngân sách · khách sạn) để lên kế hoạch trọn gói.</p>

          <div className="bg-white rounded-2xl p-4 shadow-sm mb-4">
            <textarea
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              rows={3}
              placeholder="Mô tả chuyến đi bạn muốn..."
              className="w-full border border-slate-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-violet-400 resize-none"
            />
            <div className="flex flex-wrap gap-2 mt-3">
              {EXAMPLES.map((ex) => (
                <button key={ex} onClick={() => setGoal(ex)} className="text-xs bg-slate-100 text-slate-600 px-3 py-1.5 rounded-full hover:bg-slate-200">
                  {ex.length > 40 ? ex.slice(0, 40) + '…' : ex}
                </button>
              ))}
              <button onClick={run} disabled={agent.isPending || !goal.trim()}
                className="ml-auto px-6 py-2 bg-violet-600 text-white rounded-xl font-medium hover:bg-violet-700 disabled:opacity-40">
                {agent.isPending ? '⟳ Agent đang làm việc...' : '▶ Chạy Agent'}
              </button>
            </div>
          </div>

          {agent.isPending && (
            <div className="bg-white rounded-2xl p-6 shadow-sm text-slate-400 text-sm animate-pulse">
              Agent đang gọi các công cụ và tổng hợp kế hoạch... (có thể mất 30-60 giây)
            </div>
          )}

          {agent.isError && (
            <div className="bg-red-50 text-red-600 rounded-2xl p-4 text-sm">Lỗi khi chạy agent. Bạn đã đăng nhập và cấu hình GOOGLE_API_KEY chưa?</div>
          )}

          {agent.data && (
            <div className="space-y-4">
              {/* Tool trace */}
              {agent.data.trace?.length > 0 && (
                <div className="bg-white rounded-2xl p-4 shadow-sm">
                  <h3 className="font-semibold text-slate-700 text-sm mb-3">🛠️ Các bước agent đã thực hiện</h3>
                  <ol className="space-y-2">
                    {agent.data.trace.map((t, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm">
                        <span className="w-6 h-6 rounded-full bg-violet-100 text-violet-700 text-xs flex items-center justify-center flex-shrink-0">{i + 1}</span>
                        <div>
                          <span className="font-medium text-slate-700">{TOOL_LABELS[t.tool] || t.tool}</span>
                          <span className={`ml-2 text-xs ${t.ok ? 'text-emerald-500' : 'text-red-500'}`}>{t.ok ? '✓' : '✗'}</span>
                          <div className="text-xs text-slate-400 font-mono truncate max-w-lg">{JSON.stringify(t.args)}</div>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Final answer */}
              <div className="bg-white rounded-2xl p-6 shadow-sm">
                <h3 className="font-semibold text-slate-700 mb-3">📋 Kế hoạch</h3>
                <div className="prose prose-sm max-w-none text-slate-700 whitespace-pre-wrap">{agent.data.answer}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
