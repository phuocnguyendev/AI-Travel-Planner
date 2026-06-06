'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/navbar';
import { useRouter } from 'next/navigation';

export default function RecommendationsPage() {
  const [data, setData] = useState<any>(null);
  const router = useRouter();

  useEffect(() => {
    const stored = sessionStorage.getItem('ai_suggestions');
    if (stored) {
      setData(JSON.parse(stored));
    }
  }, []);

  if (!data) {
    return (
      <>
        <Navbar />
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
          <div className="text-center">
            <div className="text-5xl mb-4">🔍</div>
            <p className="text-slate-400 mb-4">Không có gợi ý nào</p>
            <Link href="/" className="text-sky-600 hover:underline">← Về trang chủ</Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50 py-10 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="mb-8">
            <Link href="/" className="text-slate-400 hover:text-sky-600 text-sm transition">← Tìm lại</Link>
            <h1 className="text-3xl font-bold text-slate-800 mt-3 mb-1">Gợi ý chuyến đi</h1>
            <p className="text-slate-400">AI đã tìm thấy {data.suggestions?.length || 0} chuyến đi phù hợp cho bạn</p>
          </div>

          {/* AI Suggestions */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-10">
            {data.suggestions?.map((s: any, i: number) => (
              <div key={i} className="bg-white rounded-2xl shadow-sm overflow-hidden hover:shadow-md transition">
                <div className={`h-2 ${['bg-sky-500', 'bg-violet-500', 'bg-green-500'][i % 3]}`} />
                <div className="p-5">
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="font-bold text-slate-800 text-base leading-tight">{s.title}</h3>
                    <span className="text-xs bg-sky-50 text-sky-600 px-2 py-1 rounded-full flex-shrink-0 ml-2">{s.days} ngày</span>
                  </div>
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-sm">📍</span>
                    <span className="text-slate-600 text-sm font-medium">{s.destination}</span>
                  </div>
                  <p className="text-slate-500 text-sm mb-3 leading-relaxed">{s.reason}</p>
                  {s.highlights?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-4">
                      {s.highlights.slice(0, 3).map((h: string, j: number) => (
                        <span key={j} className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">{h}</span>
                      ))}
                    </div>
                  )}
                  {s.estimatedBudget && (
                    <p className="text-green-600 text-sm font-medium mb-4">
                      💰 ~{s.estimatedBudget.toLocaleString('vi-VN')}đ
                    </p>
                  )}
                  <Link
                    href={`/trips/new`}
                    className="block w-full text-center bg-sky-600 text-white py-2 rounded-xl text-sm font-medium hover:bg-sky-700 transition"
                  >
                    Lên kế hoạch →
                  </Link>
                </div>
              </div>
            ))}
          </div>

          {/* Related destinations */}
          {data.destinations?.length > 0 && (
            <div>
              <h2 className="text-xl font-bold text-slate-800 mb-5">📍 Điểm đến liên quan</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {data.destinations.map((dest: any) => (
                  <Link key={dest.id} href={`/destinations/${dest.slug}`}>
                    <div className="bg-white rounded-xl p-4 text-center shadow-sm hover:shadow-md transition">
                      <div className="text-3xl mb-2">🏔️</div>
                      <h4 className="font-semibold text-slate-800 text-sm">{dest.name}</h4>
                      <p className="text-slate-400 text-xs mt-0.5">{dest.province}</p>
                      <span className="text-xs text-amber-500 mt-1 block">⭐ {Number(dest.rating).toFixed(1)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
