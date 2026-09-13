'use client';
import { useTrips, useDeleteTrip } from '@/hooks/useTrips';
import Link from 'next/link';
import { useAuthStore } from '@/store/auth.store';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Navbar } from '@/components/navbar';

export default function TripsPage() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const { data: trips, isLoading } = useTrips();
  const deleteTrip = useDeleteTrip();

  useEffect(() => {
    if (!user) router.push('/auth/login');
  }, [user, router]);

  const statusColors: Record<string, string> = {
    draft: 'bg-slate-100 text-slate-600',
    planned: 'bg-sky-100 text-sky-700',
    completed: 'bg-green-100 text-green-700',
  };
  const statusLabel: Record<string, string> = {
    draft: 'Bản nháp',
    planned: 'Đã lên kế hoạch',
    completed: 'Đã hoàn thành',
  };

  return (
    <>
    <Navbar />
    <div className="min-h-screen bg-slate-50 py-12 px-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">Chuyến đi của tôi</h1>
            <p className="text-slate-400 mt-1">Quản lý và lên kế hoạch các chuyến đi</p>
          </div>
          <Link href="/trips/new" className="bg-sky-600 text-white px-5 py-2.5 rounded-full font-medium hover:bg-sky-700 transition flex items-center gap-2">
            + Tạo chuyến đi
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3].map((i) => <div key={i} className="bg-white rounded-2xl h-40 animate-pulse" />)}
          </div>
        ) : !trips?.length ? (
          <div className="text-center py-24 bg-white rounded-2xl">
            <div className="text-6xl mb-4">✈️</div>
            <h3 className="text-xl font-semibold text-slate-700 mb-2">Chưa có chuyến đi nào</h3>
            <p className="text-slate-400 mb-6">Bắt đầu lên kế hoạch chuyến đi đầu tiên của bạn</p>
            <Link href="/trips/new" className="bg-sky-600 text-white px-6 py-3 rounded-full font-medium hover:bg-sky-700 transition">
              Tạo chuyến đi ngay
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {trips.map((trip) => {
              const start = new Date(trip.startDate);
              const end = new Date(trip.endDate);
              const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
              return (
                <div key={trip.id} className="bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition">
                  <div className="flex items-start justify-between mb-3">
                    <h3 className="text-lg font-bold text-slate-800">{trip.title}</h3>
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${statusColors[trip.status]}`}>
                      {statusLabel[trip.status]}
                    </span>
                  </div>
                  {trip.description && <p className="text-slate-500 text-sm mb-3">{trip.description}</p>}
                  <div className="flex gap-4 text-sm text-slate-400 mb-4">
                    <span>📅 {start.toLocaleDateString('vi-VN')} — {end.toLocaleDateString('vi-VN')}</span>
                    <span>🗓️ {days} ngày</span>
                    {trip.budget && <span>💰 {trip.budget.toLocaleString('vi-VN')}đ</span>}
                  </div>
                  <div className="flex gap-2">
                    <Link href={`/trips/${trip.id}`} className="flex-1 text-center bg-sky-50 text-sky-600 py-2 rounded-xl text-sm font-medium hover:bg-sky-100 transition">
                      Xem chi tiết
                    </Link>
                    <Link href={`/trips/${trip.id}/plan`} className="flex-1 text-center bg-violet-50 text-violet-600 py-2 rounded-xl text-sm font-medium hover:bg-violet-100 transition">
                      🤖 AI Planner
                    </Link>
                    <button
                      onClick={() => { if (confirm('Xóa chuyến đi này?')) deleteTrip.mutate(trip.id); }}
                      className="px-3 py-2 text-red-400 hover:bg-red-50 rounded-xl transition"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
    </>
  );
}
