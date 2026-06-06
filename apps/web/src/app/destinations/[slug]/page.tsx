'use client';
import { useDestination } from '@/hooks/useDestinations';
import { useSimilarDestinations } from '@/hooks/useRecommendations';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';

const TripMap = dynamic(() => import('@/components/Map/TripMap'), { ssr: false, loading: () => <div className="h-80 bg-slate-100 rounded-2xl animate-pulse" /> });

const TYPE_ICONS: Record<string, string> = {
  hotel: '🏨', restaurant: '🍜', attraction: '🏛️', cafe: '☕', transport: '🚗', activity: '🎯',
};
const REGION_LABELS: Record<string, string> = { north: 'Miền Bắc', central: 'Miền Trung', south: 'Miền Nam' };

export default function DestinationDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: destination, isLoading } = useDestination(slug);
  const { data: similarDestinations } = useSimilarDestinations(destination?.id || '');

  if (isLoading) return <div className="min-h-screen flex items-center justify-center text-slate-400">Đang tải...</div>;
  if (!destination) return <div className="min-h-screen flex items-center justify-center text-slate-400">Không tìm thấy điểm đến</div>;

  const places = destination.places || [];
  const mapPoints = places
    .filter((p: any) => p.lat && p.lng)
    .map((p: any) => ({ lat: p.lat, lng: p.lng, label: p.name, type: p.type, day: 1, time: '' }));

  const placesByType = places.reduce((acc: Record<string, any[]>, p: any) => {
    if (!acc[p.type]) acc[p.type] = [];
    acc[p.type].push(p);
    return acc;
  }, {});

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Hero */}
      <div className="relative h-72 bg-gradient-to-br from-sky-500 to-violet-600 flex items-end">
        <div className="absolute inset-0 bg-black/20" />
        <div className="relative z-10 max-w-5xl mx-auto px-6 pb-8 w-full">
          <Link href="/destinations" className="text-white/70 hover:text-white text-sm transition mb-4 block">← Điểm đến</Link>
          <div className="flex items-end justify-between">
            <div>
              <h1 className="text-4xl font-bold text-white">{destination.name}</h1>
              <p className="text-white/80 mt-1">{destination.province} · {REGION_LABELS[destination.region]}</p>
              <div className="flex flex-wrap gap-2 mt-3">
                {destination.tags?.map((tag: string) => (
                  <span key={tag} className="bg-white/20 text-white text-xs px-2 py-1 rounded-full">{tag}</span>
                ))}
              </div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-bold text-white">⭐ {destination.rating?.toFixed(1)}</div>
              <p className="text-white/70 text-sm">{destination.reviewCount} đánh giá</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Info + Places */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm">
              <h2 className="font-bold text-slate-800 mb-2">Về {destination.name}</h2>
              <p className="text-slate-500 leading-relaxed">{destination.description}</p>
            </div>

            {Object.entries(placesByType).map(([type, typePlaces]) => (
              <div key={type} className="bg-white rounded-2xl p-6 shadow-sm">
                <h3 className="font-bold text-slate-800 mb-4">{TYPE_ICONS[type] || '📍'} {type.charAt(0).toUpperCase() + type.slice(1)}</h3>
                <div className="space-y-3">
                  {(typePlaces as any[]).map((place: any) => (
                    <div key={place.id} className="flex gap-3 p-3 bg-slate-50 rounded-xl">
                      <div className="w-10 h-10 rounded-xl bg-sky-100 flex items-center justify-center text-lg flex-shrink-0">
                        {TYPE_ICONS[place.type] || '📍'}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-semibold text-slate-800 text-sm truncate">{place.name}</h4>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            {place.priceRange && <span className="text-xs text-slate-400">{place.priceRange}</span>}
                            <span className="text-xs text-amber-500">⭐ {place.rating}</span>
                          </div>
                        </div>
                        <p className="text-slate-500 text-xs mt-0.5">{place.description}</p>
                        {place.address && <p className="text-slate-400 text-xs mt-1">📍 {place.address}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {places.length === 0 && (
              <div className="bg-white rounded-2xl p-8 text-center shadow-sm text-slate-400">
                Chưa có thông tin địa điểm cụ thể
              </div>
            )}

            {/* Similar Destinations */}
            {similarDestinations && similarDestinations.length > 0 && (
              <div className="bg-white rounded-2xl p-6 shadow-sm">
                <h3 className="font-bold text-slate-800 mb-4">🗺️ Điểm đến tương tự</h3>
                <div className="grid grid-cols-2 gap-3">
                  {similarDestinations.map((dest: any) => (
                    <Link key={dest.id} href={`/destinations/${dest.slug}`}>
                      <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl hover:bg-sky-50 transition group">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-sky-400 to-violet-500 flex items-center justify-center text-white text-xl flex-shrink-0 overflow-hidden">
                          {dest.imageUrl ? (
                            <img src={dest.imageUrl} alt={dest.name} className="w-full h-full object-cover" />
                          ) : (
                            '🏔️'
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-slate-800 text-sm truncate group-hover:text-sky-700 transition">{dest.name}</h4>
                          <p className="text-slate-400 text-xs">{dest.province}</p>
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className="text-xs text-amber-500">⭐ {Number(dest.rating).toFixed(1)}</span>
                            {dest.score !== undefined && (
                              <span className="text-xs text-violet-500 ml-1">{Math.round(dest.score * 100)}% tương tự</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Map + CTA */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <h3 className="font-semibold text-slate-700 mb-3 text-sm">🗺️ Bản đồ</h3>
              <div className="h-64 rounded-xl overflow-hidden">
                <TripMap points={mapPoints} />
              </div>
            </div>

            <div className="bg-gradient-to-br from-violet-600 to-sky-600 rounded-2xl p-6 text-white">
              <h3 className="font-bold text-lg mb-2">Lên kế hoạch đến {destination.name}</h3>
              <p className="text-white/80 text-sm mb-4">AI sẽ tạo lịch trình chi tiết cho bạn</p>
              <Link href="/trips/new" className="block w-full text-center bg-white text-violet-600 py-2.5 rounded-xl font-semibold hover:bg-white/90 transition text-sm">
                Tạo chuyến đi ngay →
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
