'use client';
import { useState } from 'react';
import { useTrip } from '@/hooks/useTrips';
import { useProposals, useDecideProposal, useEnrichCoords } from '@/hooks/useItinerary';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import ItineraryTimeline from '@/components/Timeline/ItineraryTimeline';

const TripMap = dynamic(() => import('@/components/Map/TripMap'), { ssr: false, loading: () => <div className="w-full h-full bg-slate-100 rounded-2xl animate-pulse" /> });

// Map points come from REAL coordinates on the itinerary items (enriched from
// the DB) — no hardcoded coordinate tables. Items without coords are omitted.
function extractMapPoints(itinerary: any[]): any[] {
  const points: any[] = [];
  itinerary.forEach((day) => {
    (day.items || []).forEach((item: any) => {
      if (item.lat != null && item.lng != null) {
        points.push({ lat: item.lat, lng: item.lng, label: item.name, type: item.type, day: day.day, time: item.time });
      }
    });
  });
  return points;
}

function guessCenter(points: any[]): [number, number] | undefined {
  return points.length ? [points[0].lat, points[0].lng] : undefined;
}

type TabType = 'timeline' | 'map' | 'both';

export default function TripDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: trip, isLoading } = useTrip(id);
  const { data: proposals } = useProposals(id);
  const decide = useDecideProposal(id);
  const { data: enrichedItins } = useEnrichCoords(id, trip?.itineraries || []);
  const [activeDay, setActiveDay] = useState(0);
  const [view, setView] = useState<TabType>('both');

  if (isLoading) return <div className="min-h-screen flex items-center justify-center text-slate-400">Đang tải...</div>;
  if (!trip) return <div className="min-h-screen flex items-center justify-center text-slate-400">Không tìm thấy chuyến đi</div>;

  const start = new Date(trip.startDate);
  const end = new Date(trip.endDate);
  const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  const itineraries = enrichedItins || trip.itineraries || [];
  const mapPoints = extractMapPoints(itineraries);
  const center = guessCenter(mapPoints);

  const hasItinerary = itineraries.length > 0;

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      {/* Top bar */}
      <div className="bg-white border-b border-slate-100 px-6 py-3 flex items-center gap-4 flex-shrink-0">
        <Link href="/trips" className="text-slate-400 hover:text-sky-600 transition text-sm">← Chuyến đi</Link>
        <div className="flex-1 min-w-0">
          <h1 className="font-bold text-slate-800 truncate">{trip.title}</h1>
          <p className="text-xs text-slate-400">
            {start.toLocaleDateString('vi-VN')} — {end.toLocaleDateString('vi-VN')} · {days} ngày
            {trip.budget ? ` · ${trip.budget.toLocaleString('vi-VN')}đ` : ''}
          </p>
          {(trip.cities?.length ?? 0) > 0 && (
            <div className="flex items-center gap-1 mt-1 text-xs text-slate-500 flex-wrap">
              {(trip.cities ?? []).map((c: any, i: number) => (
                <span key={c.id} className="flex items-center gap-1">
                  {i > 0 && <span className="text-slate-300">→</span>}
                  <span className="bg-sky-50 text-sky-700 px-2 py-0.5 rounded-full">
                    {c.name}{c.nights ? ` · ${c.nights} đêm` : ''}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* View toggles */}
        {hasItinerary && (
          <div className="flex gap-1 bg-slate-100 rounded-xl p-1">
            {([['timeline', '📋 Timeline'], ['both', '⬛ Cả hai'], ['map', '🗺️ Bản đồ']] as [TabType, string][]).map(([v, label]) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${view === v ? 'bg-white shadow-sm text-slate-800' : 'text-slate-500 hover:text-slate-700'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <Link href={`/trips/${id}/plan`} className="bg-violet-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-violet-700 transition flex-shrink-0">
          🤖 AI Planner
        </Link>
      </div>

      {/* Pending change proposals (F8: propose → approve → apply → version) */}
      {(proposals || []).filter((p: any) => p.status === 'pending').length > 0 && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-3 flex-shrink-0 space-y-2">
          {(proposals || []).filter((p: any) => p.status === 'pending').map((p: any) => (
            <div key={p.id} className="flex items-center gap-3 flex-wrap">
              <span className="text-sm text-amber-800">🔀 {p.reason || 'Đề xuất thay đổi'} <span className="text-amber-600 text-xs">({p.createdBy})</span></span>
              {p.impact && (
                <span className="text-xs text-amber-600">
                  {p.impact.costDelta ? `${p.impact.costDelta > 0 ? '+' : ''}${Number(p.impact.costDelta).toLocaleString('vi-VN')}đ ` : ''}
                  {p.impact.activityDelta ? `${p.impact.activityDelta > 0 ? '+' : ''}${p.impact.activityDelta} hoạt động` : ''}
                </span>
              )}
              <div className="ml-auto flex gap-2">
                <button onClick={() => decide.mutate({ pid: p.id, decision: 'approve' })} disabled={decide.isPending}
                  className="px-3 py-1 rounded-full text-xs bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40">Áp dụng</button>
                <button onClick={() => decide.mutate({ pid: p.id, decision: 'reject' })} disabled={decide.isPending}
                  className="px-3 py-1 rounded-full text-xs bg-white text-slate-600 border border-slate-200 hover:bg-slate-50">Giữ hiện tại</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Main content */}
      {!hasItinerary ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <div className="text-6xl mb-4">🤖</div>
            <h3 className="text-xl font-semibold text-slate-700 mb-2">Chưa có lịch trình</h3>
            <p className="text-slate-400 mb-6">Dùng AI Planner để tạo lịch trình chi tiết</p>
            <Link href={`/trips/${id}/plan`} className="bg-violet-600 text-white px-6 py-3 rounded-full font-medium hover:bg-violet-700 transition">
              Tạo lịch trình với AI
            </Link>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex overflow-hidden">
          {/* Timeline panel */}
          {(view === 'timeline' || view === 'both') && (
            <div className={`${view === 'both' ? 'w-96' : 'flex-1'} flex-shrink-0 bg-white border-r border-slate-100 overflow-hidden`}>
              <ItineraryTimeline
                itinerary={itineraries.map((itin: any) => ({
                  day: itin.day,
                  date: itin.date,
                  title: undefined,
                  items: itin.items || [],
                }))}
                activeDay={activeDay}
                onDayChange={setActiveDay}
              />
            </div>
          )}

          {/* Map panel */}
          {(view === 'map' || view === 'both') && (
            <div className="flex-1 p-4 overflow-hidden">
              {mapPoints.length > 0 ? (
                <TripMap points={mapPoints} center={center} />
              ) : (
                <div className="w-full h-full rounded-2xl overflow-hidden relative">
                  <TripMap
                    points={[]}
                    center={center || [16.0, 106.0]}
                  />
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="bg-white/90 backdrop-blur rounded-xl px-4 py-3 text-center shadow-sm">
                      <p className="text-slate-600 text-sm font-medium">🗺️ Bản đồ Việt Nam</p>
                      <p className="text-slate-400 text-xs mt-0.5">Địa điểm sẽ được đánh dấu tự động</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
