'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const ITEM_ICONS: Record<string, string> = {
  breakfast: '🍳', lunch: '🍜', dinner: '🍽️', attraction: '🏛️',
  hotel: '🏨', transport: '🚗', activity: '🎯', cafe: '☕', restaurant: '🍜',
};

export default function SharedTripPage() {
  const { shareId } = useParams<{ shareId: string }>();
  const [trip, setTrip] = useState<any>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');

  useEffect(() => {
    fetch(`${API_URL}/shared/${shareId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((body) => { setTrip(body.data ?? body); setState('ok'); })
      .catch(() => setState('error'));
  }, [shareId]);

  if (state === 'loading') return <div className="min-h-screen flex items-center justify-center text-slate-400">Đang tải...</div>;
  if (state === 'error' || !trip) return <div className="min-h-screen flex items-center justify-center text-slate-400">Không tìm thấy lịch trình được chia sẻ</div>;

  const days = trip.itineraries || [];

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-white border-b border-slate-100">
        <div className="max-w-3xl mx-auto px-6 py-5 flex items-center justify-between">
          <Link href="/" className="text-lg font-bold text-sky-600">✈️ Vietnam Travel AI</Link>
          <span className="text-xs bg-slate-100 text-slate-500 px-3 py-1 rounded-full">Chỉ xem</span>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-8">
        <div className="bg-gradient-to-r from-violet-600 to-sky-600 text-white rounded-2xl p-6 mb-6">
          <h1 className="text-2xl font-bold mb-1">{trip.title}</h1>
          {trip.description && <p className="text-white/80 text-sm mb-2">{trip.description}</p>}
          <div className="flex flex-wrap gap-4 text-sm text-white/80">
            <span>📅 {new Date(trip.startDate).toLocaleDateString('vi-VN')} — {new Date(trip.endDate).toLocaleDateString('vi-VN')}</span>
            {trip.budget && <span>💰 {Number(trip.budget).toLocaleString('vi-VN')}đ</span>}
            {trip.ownerName && <span>👤 {trip.ownerName}</span>}
          </div>
        </div>

        {days.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center text-slate-400">Lịch trình chưa có nội dung</div>
        ) : (
          <div className="space-y-6">
            {days.map((day: any) => (
              <div key={day.day} className="bg-white rounded-2xl p-6 shadow-sm">
                <h3 className="font-bold text-slate-800 mb-4">Ngày {day.day}
                  {day.date && <span className="text-slate-400 font-normal text-sm ml-2">{new Date(day.date).toLocaleDateString('vi-VN')}</span>}
                </h3>
                <div className="space-y-3">
                  {(day.items || []).map((item: any, i: number) => (
                    <div key={i} className="flex gap-3">
                      <div className="text-center w-14 flex-shrink-0">
                        <div className="text-xs text-slate-400 font-mono">{item.time}</div>
                        <div className="text-xl mt-1">{ITEM_ICONS[item.type] || '📍'}</div>
                      </div>
                      <div className="flex-1 bg-slate-50 rounded-xl p-3">
                        <div className="flex items-start justify-between">
                          <h4 className="font-semibold text-slate-800 text-sm">{item.name}</h4>
                          {item.estimatedCost > 0 && <span className="text-xs text-green-600">{Number(item.estimatedCost).toLocaleString('vi-VN')}đ</span>}
                        </div>
                        {item.description && <p className="text-slate-500 text-sm mt-0.5">{item.description}</p>}
                        {item.address && <p className="text-slate-400 text-xs mt-1">📍 {item.address}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="text-center mt-8">
          <Link href="/" className="text-sky-600 text-sm hover:underline">Tạo lịch trình của riêng bạn với AI →</Link>
        </div>
      </div>
    </div>
  );
}
