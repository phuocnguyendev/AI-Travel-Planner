'use client';
import { useState } from 'react';
import { useTrip } from '@/hooks/useTrips';
import { useGenerateItinerary } from '@/hooks/useAI';
import { useParams } from 'next/navigation';
import Link from 'next/link';

const INTERESTS = ['Ẩm thực', 'Văn hóa', 'Thiên nhiên', 'Mua sắm', 'Chụp ảnh', 'Phiêu lưu', 'Nghỉ dưỡng', 'Lịch sử'];
const STYLES = ['Tiết kiệm', 'Cân bằng', 'Thoải mái', 'Sang trọng'];
const ITEM_ICONS: Record<string, string> = {
  breakfast: '🍳', lunch: '🍜', dinner: '🍽️',
  attraction: '🏛️', hotel: '🏨', transport: '🚗',
  activity: '🎯', cafe: '☕', restaurant: '🍜',
};

export default function PlanPage() {
  const { id } = useParams<{ id: string }>();
  const { data: trip, isLoading: tripLoading } = useTrip(id);
  const generate = useGenerateItinerary();

  const [destination, setDestination] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [travelStyle, setTravelStyle] = useState('Cân bằng');
  const [groupSize, setGroupSize] = useState(1);
  const [specialRequests, setSpecialRequests] = useState('');
  const [result, setResult] = useState<any>(null);
  const [activeDay, setActiveDay] = useState(0);

  const handleGenerate = async () => {
    if (!trip || !destination) return;
    const res = await generate.mutateAsync({
      destination,
      startDate: trip.startDate.split('T')[0],
      endDate: trip.endDate.split('T')[0],
      budget: trip.budget ?? undefined,
      interests,
      travelStyle,
      groupSize,
      specialRequests: specialRequests || undefined,
      tripId: id,
    });
    setResult(res);
    setActiveDay(0);
  };

  const toggleInterest = (i: string) => {
    setInterests((prev) => prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]);
  };

  if (tripLoading) {
    return <div className="min-h-screen flex items-center justify-center"><div className="text-slate-400">Đang tải...</div></div>;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <div className="bg-white border-b border-slate-100 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center gap-4">
          <Link href="/trips" className="text-slate-400 hover:text-sky-600 transition">←</Link>
          <div>
            <h1 className="font-bold text-slate-800">{trip?.title}</h1>
            <p className="text-sm text-slate-400">
              {trip && `${new Date(trip.startDate).toLocaleDateString('vi-VN')} — ${new Date(trip.endDate).toLocaleDateString('vi-VN')}`}
              {trip?.budget && ` · ${trip.budget.toLocaleString('vi-VN')}đ`}
            </p>
          </div>
          <span className="ml-auto text-sm bg-violet-100 text-violet-600 px-3 py-1 rounded-full font-medium">🤖 AI Planner</span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {!result ? (
          /* Setup Form */
          <div className="max-w-2xl mx-auto">
            <div className="bg-white rounded-2xl shadow-sm p-8">
              <h2 className="text-xl font-bold text-slate-800 mb-1">Tuỳ chỉnh lịch trình AI</h2>
              <p className="text-slate-400 text-sm mb-6">Claude AI sẽ tạo lịch trình chi tiết theo sở thích của bạn</p>

              <div className="space-y-5">
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1">Điểm đến *</label>
                  <input
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="VD: Đà Lạt, Hội An, Phú Quốc..."
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-violet-400"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-2">Sở thích</label>
                  <div className="flex flex-wrap gap-2">
                    {INTERESTS.map((i) => (
                      <button
                        key={i}
                        onClick={() => toggleInterest(i)}
                        className={`px-3 py-1.5 rounded-full text-sm transition ${interests.includes(i) ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                      >
                        {i}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-2">Phong cách du lịch</label>
                  <div className="flex gap-2">
                    {STYLES.map((s) => (
                      <button
                        key={s}
                        onClick={() => setTravelStyle(s)}
                        className={`flex-1 py-2 rounded-xl text-sm font-medium transition ${travelStyle === s ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1">Số người</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={groupSize}
                    onChange={(e) => setGroupSize(Number(e.target.value))}
                    className="w-24 border border-slate-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-violet-400"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1">Yêu cầu đặc biệt</label>
                  <textarea
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="VD: Có trẻ nhỏ, ăn chay, không leo núi..."
                    rows={2}
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-violet-400 resize-none"
                  />
                </div>

                <button
                  onClick={handleGenerate}
                  disabled={!destination || generate.isPending}
                  className="w-full bg-violet-600 text-white py-3.5 rounded-xl font-semibold hover:bg-violet-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {generate.isPending ? (
                    <>
                      <span className="animate-spin">⟳</span>
                      Claude đang tạo lịch trình... (30-60 giây)
                    </>
                  ) : (
                    '✨ Tạo lịch trình với AI'
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Itinerary Result */
          <div>
            {/* Summary */}
            <div className="bg-gradient-to-r from-violet-600 to-sky-600 text-white rounded-2xl p-6 mb-6">
              <h2 className="text-xl font-bold mb-2">{result.summary}</h2>
              <div className="flex gap-6 text-sm text-white/80 mb-4">
                <span>💰 Ước tính: {result.totalEstimatedCost?.toLocaleString('vi-VN')}đ</span>
                <span>📅 {result.itinerary?.length} ngày</span>
              </div>
              {result.highlights?.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {result.highlights.map((h: string, i: number) => (
                    <span key={i} className="bg-white/20 px-3 py-1 rounded-full text-sm">{h}</span>
                  ))}
                </div>
              )}
            </div>

            {/* Tips */}
            {result.tips?.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6">
                <h3 className="font-semibold text-amber-800 mb-2">💡 Mẹo du lịch</h3>
                <ul className="space-y-1">
                  {result.tips.map((t: string, i: number) => (
                    <li key={i} className="text-amber-700 text-sm">• {t}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex gap-6">
              {/* Day tabs */}
              <div className="w-40 flex-shrink-0">
                <div className="space-y-2 sticky top-20">
                  {result.itinerary?.map((day: any, i: number) => (
                    <button
                      key={i}
                      onClick={() => setActiveDay(i)}
                      className={`w-full text-left px-4 py-3 rounded-xl transition ${activeDay === i ? 'bg-violet-600 text-white' : 'bg-white text-slate-600 hover:bg-violet-50'}`}
                    >
                      <div className="font-semibold text-sm">Ngày {day.day}</div>
                      <div className="text-xs opacity-70">{new Date(day.date).toLocaleDateString('vi-VN', { month: 'short', day: 'numeric' })}</div>
                    </button>
                  ))}
                  <button
                    onClick={() => { setResult(null); }}
                    className="w-full mt-4 text-center px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-sm hover:bg-slate-200 transition"
                  >
                    ↩ Làm lại
                  </button>
                </div>
              </div>

              {/* Day detail */}
              {result.itinerary?.[activeDay] && (
                <div className="flex-1">
                  <div className="bg-white rounded-2xl p-6 shadow-sm">
                    <h3 className="text-lg font-bold text-slate-800 mb-1">{result.itinerary[activeDay].title}</h3>
                    <p className="text-violet-600 text-sm mb-6">{result.itinerary[activeDay].theme}</p>
                    <div className="space-y-4">
                      {result.itinerary[activeDay].items?.map((item: any, i: number) => (
                        <div key={i} className="flex gap-4">
                          <div className="text-center w-16 flex-shrink-0">
                            <div className="text-xs text-slate-400 font-mono">{item.time}</div>
                            <div className="text-2xl mt-1">{ITEM_ICONS[item.type] || '📍'}</div>
                          </div>
                          <div className="flex-1 bg-slate-50 rounded-xl p-4">
                            <div className="flex items-start justify-between mb-1">
                              <h4 className="font-semibold text-slate-800">{item.name}</h4>
                              {item.estimatedCost > 0 && (
                                <span className="text-xs text-green-600 font-medium">{item.estimatedCost.toLocaleString('vi-VN')}đ</span>
                              )}
                            </div>
                            <p className="text-slate-500 text-sm">{item.description}</p>
                            {item.address && <p className="text-slate-400 text-xs mt-1">📍 {item.address}</p>}
                            {item.tips && (
                              <p className="text-amber-600 text-xs mt-2 bg-amber-50 px-2 py-1 rounded-lg">💡 {item.tips}</p>
                            )}
                            <span className="text-xs text-slate-300 mt-1 block">{item.duration} phút</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
