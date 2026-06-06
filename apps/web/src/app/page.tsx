'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/navbar';
import { useTrending, useSemanticSearch, useTripSuggest } from '@/hooks/useRecommendations';
import { useAuthStore } from '@/store/auth.store';
import { useRouter } from 'next/navigation';

function DestinationCard({ dest }: { dest: any }) {
  return (
    <Link href={`/destinations/${dest.slug}`}>
      <div className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-lg transition-all group cursor-pointer">
        <div className="h-44 bg-gradient-to-br from-sky-400 to-blue-500 relative overflow-hidden">
          {dest.imageUrl ? (
            <img src={dest.imageUrl} alt={dest.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
          ) : (
            <div className="flex items-center justify-center h-full text-5xl">🏔️</div>
          )}
          <span className="absolute top-3 right-3 bg-white/90 text-sky-700 text-xs font-semibold px-2 py-1 rounded-full">
            ⭐ {Number(dest.rating).toFixed(1)}
          </span>
          {dest.score !== undefined && (
            <span className="absolute top-3 left-3 bg-violet-600/90 text-white text-xs font-semibold px-2 py-1 rounded-full">
              {Math.round(dest.score * 100)}% phù hợp
            </span>
          )}
        </div>
        <div className="p-4">
          <h3 className="font-bold text-slate-800">{dest.name}</h3>
          <p className="text-slate-400 text-sm">{dest.province}</p>
          <div className="flex flex-wrap gap-1 mt-2">
            {(dest.tags || []).slice(0, 3).map((tag: string) => (
              <span key={tag} className="text-xs bg-sky-50 text-sky-600 px-2 py-0.5 rounded-full">{tag}</span>
            ))}
          </div>
        </div>
      </div>
    </Link>
  );
}

function AISearchBar() {
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const { data: results, isLoading } = useSemanticSearch(submitted);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(query);
  };

  return (
    <div className="w-full max-w-2xl mx-auto">
      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="VD: đi biển đẹp gần Sài Gòn, núi mát mẻ cho gia đình..."
          className="flex-1 bg-white/95 backdrop-blur rounded-full px-6 py-3.5 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-white shadow-lg"
        />
        <button
          type="submit"
          className="bg-white text-sky-600 px-6 py-3.5 rounded-full font-semibold hover:bg-sky-50 transition shadow-lg flex-shrink-0"
        >
          🔍 Tìm
        </button>
      </form>

      {submitted && (
        <div className="mt-4 bg-white rounded-2xl shadow-xl p-4 max-h-80 overflow-y-auto">
          {isLoading ? (
            <div className="text-center text-slate-400 py-4">Đang tìm kiếm...</div>
          ) : results?.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-400 mb-3">Tìm thấy {results.length} điểm đến phù hợp</p>
              {results.map((dest: any) => (
                <Link key={dest.id} href={`/destinations/${dest.slug}`}>
                  <div className="flex items-center gap-3 p-2 hover:bg-slate-50 rounded-xl transition">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-400 to-violet-500 flex items-center justify-center text-white text-lg flex-shrink-0">🏔️</div>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-slate-800 text-sm">{dest.name}</div>
                      <div className="text-slate-400 text-xs truncate">{dest.province} · {dest.description?.slice(0, 50)}...</div>
                    </div>
                    {dest.score !== undefined && (
                      <span className="text-xs text-violet-600 font-medium">{Math.round(dest.score * 100)}%</span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center text-slate-400 py-4">Không tìm thấy điểm đến phù hợp</div>
          )}
        </div>
      )}
    </div>
  );
}

function TripSuggestWidget() {
  const [prompt, setPrompt] = useState('');
  const suggest = useTripSuggest();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const handleSuggest = async () => {
    if (!prompt.trim()) return;
    const result = await suggest.mutateAsync({ prompt, userId: user?.id });
    if (result.suggestions?.length > 0) {
      sessionStorage.setItem('ai_suggestions', JSON.stringify(result));
      router.push('/recommendations');
    }
  };

  const examples = [
    'Đi biển 3 ngày cuối tuần gần Hà Nội',
    'Khám phá núi rừng cho gia đình có trẻ nhỏ',
    'Chuyến đi lãng mạn 2 người ngân sách 5 triệu',
    'Trekking vùng cao nguyên đá',
  ];

  return (
    <div className="bg-gradient-to-br from-violet-600 to-sky-600 rounded-2xl p-6 text-white">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-2xl">🤖</span>
        <h3 className="font-bold text-lg">AI gợi ý chuyến đi</h3>
      </div>
      <p className="text-white/80 text-sm mb-4">Mô tả chuyến đi mơ ước, AI sẽ tìm điểm đến phù hợp nhất</p>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="VD: Tôi muốn đi nghỉ dưỡng 4 ngày, thích biển đẹp và ẩm thực ngon..."
        rows={3}
        className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-white/50 focus:outline-none focus:bg-white/20 resize-none text-sm mb-3"
      />
      <div className="flex flex-wrap gap-2 mb-3">
        {examples.map((ex) => (
          <button key={ex} onClick={() => setPrompt(ex)} className="text-xs bg-white/15 hover:bg-white/25 text-white px-3 py-1.5 rounded-full transition">
            {ex}
          </button>
        ))}
      </div>
      <button
        onClick={handleSuggest}
        disabled={!prompt.trim() || suggest.isPending}
        className="w-full bg-white text-violet-600 py-2.5 rounded-xl font-semibold hover:bg-white/90 transition disabled:opacity-50 text-sm"
      >
        {suggest.isPending ? '✨ Đang tìm kiếm...' : '✨ Tìm chuyến đi phù hợp'}
      </button>
    </div>
  );
}

export default function HomePage() {
  const { data: trending, isLoading } = useTrending(8);

  return (
    <main className="min-h-screen">
      <Navbar />

      {/* Hero */}
      <section className="relative bg-gradient-to-br from-sky-600 via-blue-600 to-violet-700 text-white py-24 px-6">
        <div className="absolute inset-0 bg-black/10" />
        <div className="relative max-w-4xl mx-auto text-center">
          <div className="inline-block bg-white/10 backdrop-blur px-4 py-1.5 rounded-full text-sm mb-6">
            ✈️ AI Travel Planner Vietnam
          </div>
          <h1 className="text-5xl font-bold mb-4 leading-tight">
            Tìm chuyến đi hoàn hảo<br />
            <span className="text-sky-200">chỉ với một câu hỏi</span>
          </h1>
          <p className="text-xl text-sky-100 mb-10 max-w-xl mx-auto">
            AI tìm điểm đến, lên lịch trình, ước tính chi phí — bạn chỉ cần tận hưởng.
          </p>
          <AISearchBar />
          <div className="flex gap-4 justify-center mt-8">
            <Link href="/destinations" className="bg-white/20 backdrop-blur border border-white/30 text-white px-6 py-2.5 rounded-full text-sm font-medium hover:bg-white/30 transition">
              Xem tất cả điểm đến
            </Link>
            <Link href="/trips/new" className="bg-white text-sky-700 px-6 py-2.5 rounded-full text-sm font-semibold hover:bg-sky-50 transition">
              Tạo chuyến đi →
            </Link>
          </div>
        </div>
      </section>

      {/* AI Trip Suggest + Trending */}
      <section className="py-16 px-6 bg-slate-50">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-1">
              <TripSuggestWidget />
            </div>
            <div className="lg:col-span-2">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-2xl font-bold text-slate-800">🔥 Điểm đến nổi bật</h2>
                <Link href="/destinations" className="text-sky-600 text-sm hover:underline">Xem tất cả →</Link>
              </div>
              {isLoading ? (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {[1,2,3,4,5,6].map((i) => <div key={i} className="h-52 bg-white rounded-2xl animate-pulse" />)}
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {(trending || []).slice(0, 6).map((dest: any) => (
                    <DestinationCard key={dest.id} dest={dest} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-16 px-6 bg-white">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-slate-800 mb-12">Tại sao chọn chúng tôi?</h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {[
              { icon: '🔍', title: 'Tìm kiếm thông minh', desc: 'Tìm điểm đến bằng ngôn ngữ tự nhiên, AI hiểu ý bạn' },
              { icon: '🤖', title: 'AI lên lịch', desc: 'Claude tạo lịch trình chi tiết theo sở thích' },
              { icon: '🗺️', title: 'Bản đồ tương tác', desc: 'Xem hành trình trên bản đồ, tối ưu lộ trình' },
              { icon: '💡', title: 'Gợi ý cá nhân hóa', desc: 'Học từ lịch sử để gợi ý chuyến đi phù hợp hơn' },
            ].map((f) => (
              <div key={f.title} className="text-center p-5 rounded-2xl bg-slate-50 hover:bg-sky-50 transition">
                <div className="text-3xl mb-3">{f.icon}</div>
                <h3 className="font-semibold text-slate-800 mb-1 text-sm">{f.title}</h3>
                <p className="text-slate-400 text-xs">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 px-6 bg-gradient-to-r from-sky-600 to-violet-600 text-white">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-3xl font-bold mb-3">Sẵn sàng khám phá Việt Nam?</h2>
          <p className="text-white/80 mb-8">Tạo tài khoản miễn phí và bắt đầu hành trình của bạn</p>
          <Link href="/auth/register" className="bg-white text-sky-700 px-10 py-4 rounded-full text-lg font-semibold hover:bg-sky-50 transition shadow-lg">
            Bắt đầu miễn phí ✈️
          </Link>
        </div>
      </section>
    </main>
  );
}
