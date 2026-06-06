'use client';
import { useState } from 'react';
import { useDestinations } from '@/hooks/useDestinations';
import Link from 'next/link';

const REGIONS = [
  { value: '', label: 'Tat ca' },
  { value: 'north', label: 'Mien Bac' },
  { value: 'central', label: 'Mien Trung' },
  { value: 'south', label: 'Mien Nam' },
];

export default function DestinationsPage() {
  const [region, setRegion] = useState('');
  const [search, setSearch] = useState('');
  const { data, isLoading } = useDestinations({ region: region || undefined, search: search || undefined });

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-6">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-4xl font-bold text-slate-800 mb-2">Diem den noi bat</h1>
        <p className="text-slate-500 mb-8">Kham pha ve dep da dang cua Viet Nam</p>

        {/* Filters */}
        <div className="flex gap-4 mb-8 flex-wrap">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tim kiem diem den..."
            className="border border-slate-200 rounded-full px-5 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-sky-400 w-64"
          />
          <div className="flex gap-2">
            {REGIONS.map((r) => (
              <button
                key={r.value}
                onClick={() => setRegion(r.value)}
                className={`px-4 py-2 rounded-full text-sm font-medium transition ${region === r.value ? 'bg-sky-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:border-sky-400'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="bg-white rounded-2xl h-64 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {data?.data?.map((dest: any) => (
              <Link href={`/destinations/${dest.slug}`} key={dest.id}>
                <div className="bg-white rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition group cursor-pointer">
                  <div className="h-44 bg-gradient-to-br from-sky-400 to-blue-500 relative">
                    {dest.imageUrl ? (
                      <img src={dest.imageUrl} alt={dest.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex items-center justify-center h-full text-white text-5xl">🏔️</div>
                    )}
                    <span className="absolute top-3 right-3 bg-white/90 text-sky-700 text-xs font-semibold px-2 py-1 rounded-full">
                      ⭐ {dest.rating.toFixed(1)}
                    </span>
                  </div>
                  <div className="p-4">
                    <h3 className="font-bold text-slate-800 text-lg">{dest.name}</h3>
                    <p className="text-slate-400 text-sm">{dest.province}</p>
                    <div className="flex flex-wrap gap-1 mt-2">
                      {dest.tags.slice(0, 3).map((tag: string) => (
                        <span key={tag} className="text-xs bg-sky-50 text-sky-600 px-2 py-0.5 rounded-full">{tag}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        {!isLoading && (!data?.data?.length) && (
          <div className="text-center py-20 text-slate-400">
            <div className="text-5xl mb-4">🔍</div>
            <p>Khong tim thay diem den nao</p>
          </div>
        )}
      </div>
    </div>
  );
}
