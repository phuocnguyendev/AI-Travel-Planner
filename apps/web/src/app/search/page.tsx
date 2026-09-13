'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/navbar';
import { useSearchDestinations, useAutocomplete } from '@/hooks/useSearch';

const REGION_LABELS: Record<string, string> = { north: 'Miền Bắc', central: 'Miền Trung', south: 'Miền Nam' };

export default function SearchPage() {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<string>('');
  const [tags, setTags] = useState<string[]>([]);
  const [minRating, setMinRating] = useState(0);
  const [page, setPage] = useState(1);
  const [showSuggest, setShowSuggest] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // Debounce the typed input into the committed query.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(input);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [input]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setShowSuggest(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const { data: suggestions } = useAutocomplete(input);
  const { data, isLoading, isFetching } = useSearchDestinations({ query, region, tags, minRating, page, limit: 9 });

  const toggleTag = (t: string) => {
    setPage(1);
    setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50 py-10 px-6">
        <div className="max-w-5xl mx-auto">
          <h1 className="text-3xl font-bold text-slate-800 mb-1">Tìm kiếm điểm đến</h1>
          <p className="text-slate-400 mb-6">Gõ không dấu vẫn ra — fuzzy, gợi ý tức thì, lọc theo vùng &amp; sở thích</p>

          {/* Search box with autocomplete */}
          <div ref={boxRef} className="relative mb-6">
            <input
              value={input}
              onChange={(e) => { setInput(e.target.value); setShowSuggest(true); }}
              onFocus={() => setShowSuggest(true)}
              placeholder="VD: da lat, bien, di san, trekking..."
              className="w-full px-5 py-4 rounded-2xl border border-slate-200 shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-400 text-slate-700"
            />
            {showSuggest && !!suggestions?.length && (
              <div className="absolute z-20 mt-2 w-full bg-white rounded-2xl shadow-lg border border-slate-100 overflow-hidden">
                {suggestions.map((s: any) => (
                  <Link
                    key={s.slug}
                    href={`/destinations/${s.slug}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-sky-50 transition"
                  >
                    <span className="text-lg">📍</span>
                    <span className="flex-1">
                      <span className="font-medium text-slate-700">{s.name}</span>
                      <span className="text-slate-400 text-sm"> · {REGION_LABELS[s.region] || s.region}</span>
                    </span>
                    {s.rating != null && <span className="text-amber-500 text-sm">★ {Number(s.rating).toFixed(1)}</span>}
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6">
            {/* Facets sidebar */}
            <aside className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Vùng miền</h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => { setRegion(''); setPage(1); }}
                    className={`px-3 py-1 rounded-full text-sm ${region === '' ? 'bg-sky-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}
                  >
                    Tất cả
                  </button>
                  {(data?.facets?.regions || []).map((r) => (
                    <button
                      key={r.value}
                      onClick={() => { setRegion(region === r.value ? '' : r.value); setPage(1); }}
                      className={`px-3 py-1 rounded-full text-sm ${region === r.value ? 'bg-sky-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}
                    >
                      {REGION_LABELS[r.value] || r.value} ({r.count})
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Sở thích</h3>
                <div className="flex flex-wrap gap-2">
                  {(data?.facets?.tags || []).map((t) => (
                    <button
                      key={t.value}
                      onClick={() => toggleTag(t.value)}
                      className={`px-3 py-1 rounded-full text-sm ${tags.includes(t.value) ? 'bg-violet-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}
                    >
                      {t.value} ({t.count})
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Đánh giá tối thiểu</h3>
                <input
                  type="range" min={0} max={5} step={0.5} value={minRating}
                  onChange={(e) => { setMinRating(Number(e.target.value)); setPage(1); }}
                  className="w-full"
                />
                <div className="text-sm text-slate-500">★ {minRating.toFixed(1)}+</div>
              </div>
            </aside>

            {/* Results */}
            <div>
              <div className="flex items-center justify-between mb-3 text-sm text-slate-400">
                <span>{data ? `${data.total} kết quả` : '...'}</span>
                {data && (
                  <span className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${data.engine === 'elasticsearch' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {data.engine === 'elasticsearch' ? '⚡ Elasticsearch' : 'Postgres (fallback)'}
                    </span>
                    {data.tookMs != null && <span>{data.tookMs}ms</span>}
                    {isFetching && <span className="text-sky-500">đang tải…</span>}
                  </span>
                )}
              </div>

              {isLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="bg-white rounded-2xl h-52 animate-pulse" />)}
                </div>
              ) : !data?.hits?.length ? (
                <div className="text-center py-24 bg-white rounded-2xl text-slate-400">Không tìm thấy kết quả phù hợp</div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {data.hits.map((d: any) => (
                    <Link key={d.id} href={`/destinations/${d.slug}`} className="bg-white rounded-2xl p-5 shadow-sm hover:shadow-md transition block">
                      <div className="flex items-start justify-between mb-1">
                        <h3
                          className="font-bold text-slate-800"
                          dangerouslySetInnerHTML={{ __html: d.highlight?.name?.[0] || d.name }}
                        />
                        <span className="text-amber-500 text-sm shrink-0">★ {Number(d.rating).toFixed(1)}</span>
                      </div>
                      <div className="text-xs text-slate-400 mb-2">{REGION_LABELS[d.region] || d.region} · {d.province}</div>
                      <p
                        className="text-sm text-slate-500 line-clamp-2"
                        dangerouslySetInnerHTML={{ __html: d.highlight?.description?.[0] || d.description || '' }}
                      />
                      <div className="flex flex-wrap gap-1 mt-3">
                        {(d.tags || []).slice(0, 4).map((t: string) => (
                          <span key={t} className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">{t}</span>
                        ))}
                      </div>
                    </Link>
                  ))}
                </div>
              )}

              {/* Pagination */}
              {data && data.totalPages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-8">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-600 disabled:opacity-40"
                  >
                    ← Trước
                  </button>
                  <span className="text-sm text-slate-500">Trang {data.page}/{data.totalPages}</span>
                  <button
                    disabled={page >= data.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-slate-600 disabled:opacity-40"
                  >
                    Sau →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
