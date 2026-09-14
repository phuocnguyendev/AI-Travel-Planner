'use client';
import { useState, useRef, useEffect } from 'react';
import { useTrip } from '@/hooks/useTrips';
import { useTripCollab } from '@/hooks/useTripCollab';
import { useGenerateItinerary } from '@/hooks/useAI';
import { useRegenerateDay, useAdjustItinerary, usePlanBudget, useCheckBudget, useTripAssistant, useWeatherAdjust, useSaveItinerary, useVersions, useRestoreVersion, useShareTrip, useExtractConstraints, useValidateItinerary, usePlanTrip, useScoreItinerary, useCreateProposal } from '@/hooks/useItinerary';
import { useParams } from 'next/navigation';
import Link from 'next/link';

// Representative coordinates for weather adjustment (matched by folded name).
const DEST_COORDS: Record<string, { lat: number; lng: number }> = {
  'da lat': { lat: 11.94, lng: 108.44 }, 'hoi an': { lat: 15.88, lng: 108.34 },
  'da nang': { lat: 16.05, lng: 108.22 }, 'phu quoc': { lat: 10.29, lng: 103.98 },
  'ha noi': { lat: 21.03, lng: 105.85 }, 'ho chi minh': { lat: 10.82, lng: 106.63 },
  'nha trang': { lat: 12.24, lng: 109.19 }, 'ha long': { lat: 20.91, lng: 107.18 },
  'sa pa': { lat: 22.34, lng: 103.84 }, 'ha giang': { lat: 22.82, lng: 104.98 },
};
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').trim();

const DIM_LABELS: Record<string, string> = {
  constraintSatisfaction: 'Ràng buộc',
  budget: 'Ngân sách',
  routeEfficiency: 'Lộ trình',
  preferenceMatch: 'Sở thích',
  activityDensity: 'Mật độ',
  weatherCompatibility: 'Thời tiết',
};

const INTERESTS = ['Ẩm thực', 'Văn hóa', 'Thiên nhiên', 'Mua sắm', 'Chụp ảnh', 'Phiêu lưu', 'Nghỉ dưỡng', 'Lịch sử'];
const STYLES = ['Tiết kiệm', 'Cân bằng', 'Thoải mái', 'Sang trọng'];
const ITEM_ICONS: Record<string, string> = {
  breakfast: '🍳', lunch: '🍜', dinner: '🍽️',
  attraction: '🏛️', hotel: '🏨', transport: '🚗',
  activity: '🎯', cafe: '☕', restaurant: '🍜',
};
const ADJUSTMENTS = [
  { command: 'more_food', label: '🍜 Nhiều ẩm thực' },
  { command: 'more_sightseeing', label: '🏛️ Nhiều tham quan' },
  { command: 'less_walking', label: '🚶 Ít đi bộ' },
  { command: 'cheaper', label: '💸 Rẻ hơn' },
];

export default function PlanPage() {
  const { id } = useParams<{ id: string }>();
  const { data: trip, isLoading: tripLoading } = useTrip(id);
  const generate = useGenerateItinerary();
  const regenerateDay = useRegenerateDay();
  const adjust = useAdjustItinerary();
  const planBudget = usePlanBudget();
  const checkBudget = useCheckBudget();
  const assistant = useTripAssistant();
  const weatherAdjust = useWeatherAdjust();
  const saveItinerary = useSaveItinerary(id);
  const restoreVersion = useRestoreVersion(id);
  const shareTrip = useShareTrip(id);
  const extractConstraints = useExtractConstraints();
  const validateItinerary = useValidateItinerary();
  const planTrip = usePlanTrip();
  const scoreItinerary = useScoreItinerary();
  const createProposal = useCreateProposal(id);
  const [score, setScore] = useState<any>(null);
  const [constraintText, setConstraintText] = useState('');
  const [constraints, setConstraints] = useState<any>(null);
  const [validation, setValidation] = useState<any>(null);
  const [showVersions, setShowVersions] = useState(false);
  const versions = useVersions(id, showVersions);

  const [destination, setDestination] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [travelStyle, setTravelStyle] = useState('Cân bằng');
  const [groupSize, setGroupSize] = useState(1);
  const [specialRequests, setSpecialRequests] = useState('');
  const [result, setResult] = useState<any>(null);
  const [days, setDays] = useState<any[]>([]);
  const [activeDay, setActiveDay] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [budget, setBudget] = useState<any>(null);
  const [budgetCheck, setBudgetCheck] = useState<any>(null);
  const [assistantMsg, setAssistantMsg] = useState('');
  const [assistantRes, setAssistantRes] = useState<any>(null);
  const [weatherRes, setWeatherRes] = useState<any>(null);
  const [saveMsg, setSaveMsg] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [collabMsg, setCollabMsg] = useState('');

  // Real-time collaborative editing: sync days across the owner's sessions.
  const applyingRemote = useRef(false);
  const collab = useTripCollab(id, (remoteDays) => {
    applyingRemote.current = true;
    setDays(remoteDays);
    setCollabMsg('🔄 Cập nhật từ phiên khác');
    setTimeout(() => setCollabMsg(''), 2500);
  });
  useEffect(() => {
    if (applyingRemote.current) { applyingRemote.current = false; return; }
    if (days.length) collab.pushDays(days);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days]);

  const totalDays = days.length;
  const coords = DEST_COORDS[fold(destination)];

  const handleGenerate = async () => {
    if (!trip || !destination) return;
    const res = await generate.mutateAsync({
      destination,
      startDate: trip.startDate.split('T')[0],
      endDate: trip.endDate.split('T')[0],
      budget: trip.budget ?? undefined,
      interests, travelStyle, groupSize,
      specialRequests: specialRequests || undefined,
      tripId: id,
    });
    setResult(res);
    // Backend returns { days }, older shape used { itinerary } — accept both.
    setDays(res.itinerary || res.days || []);
    setActiveDay(0);
    setBudget(null);
    setBudgetCheck(null);
  };

  const handleAdjust = async (command: string) => {
    if (!days.length) return;
    setBusy(command);
    try {
      const res = await adjust.mutateAsync({ days, command });
      setDays(res.days || days);
      setBudgetCheck(null);
    } finally { setBusy(null); }
  };

  const handleRegenerateDay = async () => {
    const current = days[activeDay];
    if (!current) return;
    setBusy('regen');
    try {
      const res = await regenerateDay.mutateAsync({
        destination, totalDays, day: current.day,
        budget: trip?.budget ?? undefined,
        interests, travelStyle, groupSize, currentDays: days,
      });
      setDays((prev) => prev.map((d) => (d.day === current.day ? res.day : d)));
      setBudgetCheck(null);
    } finally { setBusy(null); }
  };

  const handlePlanBudget = async () => {
    if (!trip?.budget) return;
    setBusy('plan-budget');
    try {
      setBudget(await planBudget.mutateAsync({ total: trip.budget, days: totalDays || 1, groupSize, travelStyle }));
    } finally { setBusy(null); }
  };

  const handleCheckBudget = async () => {
    if (!trip?.budget || !days.length) return;
    setBusy('check-budget');
    try {
      setBudgetCheck(await checkBudget.mutateAsync({ budget: trip.budget, days, groupSize }));
    } finally { setBusy(null); }
  };

  const handleAssistant = async () => {
    if (!assistantMsg.trim() || !days.length) return;
    setBusy('assistant');
    try {
      const res = await assistant.mutateAsync({ days, message: assistantMsg, context: `Điểm đến: ${destination}` });
      setAssistantRes(res);
    } finally { setBusy(null); }
  };

  const applyAssistant = () => {
    if (assistantRes?.suggestedDays?.length) {
      setDays(assistantRes.suggestedDays);
      setAssistantRes(null);
      setAssistantMsg('');
      setBudgetCheck(null);
    }
  };

  const handleWeather = async () => {
    if (!coords || !days.length) return;
    setBusy('weather');
    try {
      const res = await weatherAdjust.mutateAsync({ days, lat: coords.lat, lng: coords.lng, place: destination });
      setWeatherRes(res);
      if (res.adjusted && res.days) { setDays(res.days); setBudgetCheck(null); }
    } finally { setBusy(null); }
  };

  const handleSave = async () => {
    if (!days.length) return;
    setBusy('save');
    try {
      await saveItinerary.mutateAsync({ itineraries: days });
      setSaveMsg('✅ Đã lưu lịch trình');
      setTimeout(() => setSaveMsg(''), 3000);
      if (showVersions) versions.refetch();
    } catch {
      setSaveMsg('⚠️ Lưu thất bại');
    } finally { setBusy(null); }
  };

  const handleShare = async () => {
    setBusy('share');
    try {
      const res = await shareTrip.mutateAsync();
      setShareUrl(`${window.location.origin}${res.path}`);
    } finally { setBusy(null); }
  };

  const handleRestore = async (versionId: string) => {
    setBusy('restore');
    try {
      const trip = await restoreVersion.mutateAsync(versionId);
      const restored = trip?.itineraries || [];
      if (restored.length) setDays(restored);
      setShowVersions(false);
    } finally { setBusy(null); }
  };

  const handlePlanPipeline = async () => {
    if (!trip || !destination) return;
    const res = await planTrip.mutateAsync({
      destination,
      startDate: trip.startDate.split('T')[0],
      endDate: trip.endDate.split('T')[0],
      budget: trip.budget ?? undefined,
      groupSize, interests, travelStyle,
      freeText: specialRequests || undefined,
      tripId: id,
    });
    setResult(res);
    setDays(res.days || []);
    setConstraints(res.constraints || null);
    setValidation(res.validation || null);
    setScore(res.score || null);
    setActiveDay(0);
  };

  const handleProposeChanges = async () => {
    if (!days.length) return;
    setBusy('propose');
    try {
      await createProposal.mutateAsync({ after: days, reason: 'Đề xuất chỉnh sửa lịch trình', createdBy: 'user' });
      setSaveMsg('📤 Đã gửi đề xuất — duyệt ở trang chi tiết chuyến đi');
      setTimeout(() => setSaveMsg(''), 4000);
    } finally { setBusy(null); }
  };

  const handleScore = async () => {
    if (!days.length) return;
    setBusy('score');
    try {
      const merged = { ...(constraints || {}) };
      if (trip?.budget && !merged.budget) merged.budget = { currency: 'VND', max: trip.budget };
      const res = await scoreItinerary.mutateAsync({ days, constraints: merged, travelers: constraints?.travelers || groupSize });
      setScore(res);
      setValidation(res.validation);
    } finally { setBusy(null); }
  };

  const handleExtractConstraints = async () => {
    if (!constraintText.trim()) return;
    setBusy('constraints');
    try {
      const res = await extractConstraints.mutateAsync(constraintText);
      setConstraints(res.constraints);
    } finally { setBusy(null); }
  };

  const handleValidate = async () => {
    if (!days.length) return;
    setBusy('validate');
    try {
      const merged = { ...(constraints || {}) };
      if (trip?.budget && !merged.budget) merged.budget = { currency: 'VND', max: trip.budget };
      const res = await validateItinerary.mutateAsync({ days, constraints: merged, travelers: constraints?.travelers || groupSize });
      setValidation(res);
    } finally { setBusy(null); }
  };

  const toggleInterest = (i: string) =>
    setInterests((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i]));

  const fmt = (n?: number) => (n ?? 0).toLocaleString('vi-VN');

  if (tripLoading) {
    return <div className="min-h-screen flex items-center justify-center"><div className="text-slate-400">Đang tải...</div></div>;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-white border-b border-slate-100 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center gap-4">
          <Link href="/trips" className="text-slate-400 hover:text-sky-600 transition">←</Link>
          <div>
            <h1 className="font-bold text-slate-800">{trip?.title}</h1>
            <p className="text-sm text-slate-400">
              {trip && `${new Date(trip.startDate).toLocaleDateString('vi-VN')} — ${new Date(trip.endDate).toLocaleDateString('vi-VN')}`}
              {trip?.budget && ` · ${fmt(trip.budget)}đ`}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {collabMsg && <span className="text-xs text-sky-600">{collabMsg}</span>}
            {collab.connected && collab.peers > 1 && (
              <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full font-medium">🟢 {collab.peers} phiên</span>
            )}
            <span className="text-sm bg-violet-100 text-violet-600 px-3 py-1 rounded-full font-medium">🤖 AI Planner</span>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {!result ? (
          <div className="max-w-2xl mx-auto">
            <div className="bg-white rounded-2xl shadow-sm p-8">
              <h2 className="text-xl font-bold text-slate-800 mb-1">Tuỳ chỉnh lịch trình AI</h2>
              <p className="text-slate-400 text-sm mb-6">AI sẽ tạo lịch trình chi tiết theo sở thích của bạn</p>
              <div className="space-y-5">
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1">Điểm đến *</label>
                  <input value={destination} onChange={(e) => setDestination(e.target.value)}
                    placeholder="VD: Đà Lạt, Hội An, Phú Quốc..."
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-violet-400" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-2">Sở thích</label>
                  <div className="flex flex-wrap gap-2">
                    {INTERESTS.map((i) => (
                      <button key={i} onClick={() => toggleInterest(i)}
                        className={`px-3 py-1.5 rounded-full text-sm transition ${interests.includes(i) ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{i}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-2">Phong cách du lịch</label>
                  <div className="flex gap-2">
                    {STYLES.map((s) => (
                      <button key={s} onClick={() => setTravelStyle(s)}
                        className={`flex-1 py-2 rounded-xl text-sm font-medium transition ${travelStyle === s ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{s}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1">Số người</label>
                  <input type="number" min={1} max={20} value={groupSize} onChange={(e) => setGroupSize(Number(e.target.value))}
                    className="w-24 border border-slate-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-violet-400" />
                </div>
                <div>
                  <label className="text-sm font-medium text-slate-700 block mb-1">Yêu cầu đặc biệt</label>
                  <textarea value={specialRequests} onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="VD: Có trẻ nhỏ, ăn chay, không leo núi..." rows={2}
                    className="w-full border border-slate-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-violet-400 resize-none" />
                </div>
                <button onClick={handleGenerate} disabled={!destination || generate.isPending}
                  className="w-full bg-violet-600 text-white py-3.5 rounded-xl font-semibold hover:bg-violet-700 transition disabled:opacity-50 flex items-center justify-center gap-2">
                  {generate.isPending ? (<><span className="animate-spin">⟳</span> AI đang tạo lịch trình... (30-60 giây)</>) : ('✨ Tạo lịch trình với AI')}
                </button>
                <button onClick={handlePlanPipeline} disabled={!destination || planTrip.isPending}
                  className="w-full border border-indigo-300 text-indigo-700 py-3 rounded-xl font-semibold hover:bg-indigo-50 transition disabled:opacity-50 flex items-center justify-center gap-2">
                  {planTrip.isPending ? (<><span className="animate-spin">⟳</span> Đang lập kế hoạch &amp; kiểm định...</>) : ('🧠 Lập kế hoạch có kiểm định (tạo → validate → sửa)')}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div>
            {/* Summary */}
            <div className="bg-gradient-to-r from-violet-600 to-sky-600 text-white rounded-2xl p-6 mb-4">
              <h2 className="text-xl font-bold mb-2">{result.summary}</h2>
              <div className="flex gap-6 text-sm text-white/80">
                <span>💰 Ước tính: {fmt(result.totalEstimatedCost)}đ</span>
                <span>📅 {totalDays} ngày</span>
              </div>
            </div>

            {/* Save / Share / Versions toolbar */}
            <div className="bg-white rounded-2xl p-4 mb-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={handleSave} disabled={!!busy}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40">
                  {busy === 'save' ? '⟳' : '💾 Lưu lịch trình'}
                </button>
                <button onClick={handleShare} disabled={!!busy}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-40">
                  {busy === 'share' ? '⟳' : '🔗 Chia sẻ'}
                </button>
                <button onClick={() => setShowVersions((v) => !v)}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 text-slate-700 hover:bg-slate-200">
                  🕘 Phiên bản
                </button>
                <button onClick={handleProposeChanges} disabled={!!busy}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-amber-100 text-amber-700 hover:bg-amber-200 disabled:opacity-40">
                  {busy === 'propose' ? '⟳' : '📤 Gửi đề xuất'}
                </button>
                {saveMsg && <span className="text-sm text-slate-500">{saveMsg}</span>}
              </div>
              {shareUrl && (
                <div className="mt-2 flex items-center gap-2 text-sm">
                  <input readOnly value={shareUrl} onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-600 bg-slate-50" />
                  <button onClick={() => navigator.clipboard?.writeText(shareUrl)}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 text-white text-xs">Copy</button>
                </div>
              )}
              {showVersions && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  {versions.isLoading ? (
                    <div className="text-sm text-slate-400">Đang tải...</div>
                  ) : !versions.data?.length ? (
                    <div className="text-sm text-slate-400">Chưa có phiên bản nào. Bấm &quot;Lưu&quot; để tạo.</div>
                  ) : (
                    <ul className="space-y-1">
                      {versions.data.map((v: any) => (
                        <li key={v.id} className="flex items-center justify-between text-sm py-1">
                          <span className="text-slate-600">v{v.version} {v.label ? `· ${v.label}` : ''} <span className="text-slate-300 text-xs">{new Date(v.createdAt).toLocaleString('vi-VN')}</span></span>
                          <button onClick={() => handleRestore(v.id)} disabled={!!busy}
                            className="px-3 py-1 rounded-full text-xs bg-violet-100 text-violet-700 hover:bg-violet-200 disabled:opacity-40">
                            Khôi phục
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Adjustment toolbar */}
            <div className="bg-white rounded-2xl p-4 mb-4 shadow-sm flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate-500 mr-1">Điều chỉnh cả lịch trình:</span>
              {ADJUSTMENTS.map((a) => (
                <button key={a.command} onClick={() => handleAdjust(a.command)} disabled={!!busy}
                  className="px-3 py-1.5 rounded-full text-sm bg-slate-100 text-slate-700 hover:bg-violet-100 hover:text-violet-700 transition disabled:opacity-40">
                  {busy === a.command ? '⟳ ...' : a.label}
                </button>
              ))}
            </div>

            {/* Budget panel */}
            {trip?.budget ? (
              <div className="bg-white rounded-2xl p-4 mb-6 shadow-sm">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="font-semibold text-slate-700 text-sm">💰 Ngân sách {fmt(trip.budget)}đ</span>
                  <button onClick={handlePlanBudget} disabled={!!busy}
                    className="px-3 py-1 rounded-full text-xs bg-emerald-100 text-emerald-700 hover:bg-emerald-200 disabled:opacity-40">
                    {busy === 'plan-budget' ? '⟳' : 'Chia ngân sách'}
                  </button>
                  <button onClick={handleCheckBudget} disabled={!!busy}
                    className="px-3 py-1 rounded-full text-xs bg-sky-100 text-sky-700 hover:bg-sky-200 disabled:opacity-40">
                    {busy === 'check-budget' ? '⟳' : 'Kiểm tra vượt ngân sách'}
                  </button>
                </div>
                {budget?.breakdown && (
                  <div className="flex flex-wrap gap-3 text-sm text-slate-600 mt-2">
                    {Object.entries(budget.breakdown).map(([k, v]) => (
                      <span key={k} className="bg-slate-50 px-2 py-1 rounded-lg">{k}: <b>{fmt(v as number)}đ</b></span>
                    ))}
                  </div>
                )}
                {budgetCheck && (
                  <div className={`mt-2 text-sm px-3 py-2 rounded-xl ${budgetCheck.overBudget ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                    {budgetCheck.overBudget ? '⚠️ ' : '✅ '}{budgetCheck.message} <span className="opacity-70">(ước tính {fmt(budgetCheck.estimatedCost)}đ)</span>
                  </div>
                )}
              </div>
            ) : null}

            {/* Trip Assistant + Weather */}
            <div className="bg-white rounded-2xl p-4 mb-6 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-slate-700 text-sm">🤖 Trợ lý chuyến đi</span>
                {coords && (
                  <button onClick={handleWeather} disabled={!!busy}
                    className="px-3 py-1 rounded-full text-xs bg-cyan-100 text-cyan-700 hover:bg-cyan-200 disabled:opacity-40">
                    {busy === 'weather' ? '⟳' : '🌦️ Điều chỉnh theo thời tiết'}
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <input value={assistantMsg} onChange={(e) => setAssistantMsg(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAssistant(); }}
                  placeholder='VD: "Ngày mai đi 3 chỗ gần nhau, ăn tối chỗ local"'
                  className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-300" />
                <button onClick={handleAssistant} disabled={!!busy || !assistantMsg.trim()}
                  className="px-4 py-2 bg-violet-600 text-white rounded-xl text-sm font-medium hover:bg-violet-700 disabled:opacity-40">
                  {busy === 'assistant' ? '⟳' : 'Hỏi'}
                </button>
              </div>

              {weatherRes && (
                <div className={`mt-2 text-sm px-3 py-2 rounded-xl ${weatherRes.adjusted ? 'bg-cyan-50 text-cyan-800' : 'bg-slate-50 text-slate-600'}`}>
                  {weatherRes.adjusted ? '🌧️ Đã điều chỉnh theo dự báo mưa. ' : ''}{(weatherRes.notes || []).join(' ')}
                </div>
              )}
              {assistantRes && (
                <div className="mt-2 bg-violet-50 rounded-xl p-3">
                  <p className="text-sm text-slate-700">{assistantRes.reply}</p>
                  {assistantRes.hasChanges && (
                    <button onClick={applyAssistant}
                      className="mt-2 px-3 py-1 rounded-full text-xs bg-violet-600 text-white hover:bg-violet-700">
                      ✅ Áp dụng thay đổi
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Constraint + Validation (deterministic) */}
            <div className="bg-white rounded-2xl p-4 mb-6 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-slate-700 text-sm">🧪 Ràng buộc · Kiểm định · Chấm điểm</span>
                <div className="flex gap-2">
                  <button onClick={handleValidate} disabled={!!busy}
                    className="px-3 py-1 rounded-full text-xs bg-indigo-100 text-indigo-700 hover:bg-indigo-200 disabled:opacity-40">
                    {busy === 'validate' ? '⟳' : 'Kiểm định'}
                  </button>
                  <button onClick={handleScore} disabled={!!busy}
                    className="px-3 py-1 rounded-full text-xs bg-emerald-100 text-emerald-700 hover:bg-emerald-200 disabled:opacity-40">
                    {busy === 'score' ? '⟳' : 'Chấm điểm'}
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <input value={constraintText} onChange={(e) => setConstraintText(e.target.value)}
                  placeholder='VD: "2 người, tối đa 5km đi bộ/ngày, không dậy trước 8h, tránh chợ đêm"'
                  className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
                <button onClick={handleExtractConstraints} disabled={!!busy || !constraintText.trim()}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-sm font-medium hover:bg-indigo-700 disabled:opacity-40">
                  {busy === 'constraints' ? '⟳' : 'Trích xuất'}
                </button>
              </div>

              {constraints && (
                <div className="mt-2 flex flex-wrap gap-1 text-xs">
                  {constraints.budget?.max && <span className="bg-slate-100 px-2 py-0.5 rounded-full">💰 ≤ {Number(constraints.budget.max).toLocaleString('vi-VN')}</span>}
                  {constraints.travelers && <span className="bg-slate-100 px-2 py-0.5 rounded-full">👥 {constraints.travelers}</span>}
                  {constraints.walking?.maxKmPerDay && <span className="bg-slate-100 px-2 py-0.5 rounded-full">🚶 ≤ {constraints.walking.maxKmPerDay}km/ngày</span>}
                  {constraints.schedule?.earliestStartTime && <span className="bg-slate-100 px-2 py-0.5 rounded-full">⏰ từ {constraints.schedule.earliestStartTime}</span>}
                  {(constraints.avoid || []).map((a: string) => <span key={a} className="bg-red-50 text-red-600 px-2 py-0.5 rounded-full">🚫 {a}</span>)}
                  {(constraints.interests || []).map((i: string) => <span key={i} className="bg-sky-50 text-sky-600 px-2 py-0.5 rounded-full">{i}</span>)}
                </div>
              )}

              {score && (
                <div className="mt-3 bg-slate-50 rounded-xl p-3">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="text-2xl font-bold text-emerald-600">{score.overall}</div>
                    <div className="text-xs text-slate-500">điểm tổng · vì sao: {(score.explanation || []).join(' ')}</div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {Object.entries(score.dimensions || {}).map(([k, v]: any) => (
                      <div key={k} className="text-xs">
                        <div className="flex justify-between text-slate-500"><span>{DIM_LABELS[k] || k}</span><span>{v}</span></div>
                        <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500" style={{ width: `${v}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {validation && (
                <div className="mt-3">
                  <div className={`text-sm font-medium ${validation.valid ? 'text-emerald-600' : 'text-red-600'}`}>
                    {validation.valid ? '✅ Lịch trình hợp lệ' : `❌ ${validation.violations.filter((v: any) => v.severity === 'error').length} lỗi cần sửa`}
                    <span className="text-slate-400 font-normal"> · đã kiểm: {validation.checked.join(', ') || '—'}</span>
                  </div>
                  {validation.violations.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {validation.violations.map((v: any, i: number) => (
                        <li key={i} className={`text-sm px-3 py-1.5 rounded-lg ${v.severity === 'error' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
                          {v.severity === 'error' ? '⛔' : '⚠️'} {v.day ? `Ngày ${v.day}: ` : ''}{v.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-6">
              {/* Day tabs */}
              <div className="w-40 flex-shrink-0">
                <div className="space-y-2 sticky top-20">
                  {days.map((day: any, i: number) => (
                    <button key={i} onClick={() => setActiveDay(i)}
                      className={`w-full text-left px-4 py-3 rounded-xl transition ${activeDay === i ? 'bg-violet-600 text-white' : 'bg-white text-slate-600 hover:bg-violet-50'}`}>
                      <div className="font-semibold text-sm">Ngày {day.day}</div>
                      {day.date && <div className="text-xs opacity-70">{new Date(day.date).toLocaleDateString('vi-VN', { month: 'short', day: 'numeric' })}</div>}
                    </button>
                  ))}
                  <button onClick={() => { setResult(null); setDays([]); }}
                    className="w-full mt-4 text-center px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-sm hover:bg-slate-200 transition">
                    ↩ Làm lại
                  </button>
                </div>
              </div>

              {/* Day detail */}
              {days[activeDay] && (
                <div className="flex-1">
                  <div className="bg-white rounded-2xl p-6 shadow-sm">
                    <div className="flex items-start justify-between mb-1">
                      <div>
                        <h3 className="text-lg font-bold text-slate-800">{days[activeDay].title}</h3>
                        <p className="text-violet-600 text-sm">{days[activeDay].theme}</p>
                      </div>
                      <button onClick={handleRegenerateDay} disabled={!!busy}
                        className="px-3 py-1.5 rounded-full text-sm bg-violet-50 text-violet-600 hover:bg-violet-100 transition disabled:opacity-40 flex-shrink-0">
                        {busy === 'regen' ? '⟳ Đang tạo...' : '🔄 Tạo lại ngày này'}
                      </button>
                    </div>
                    <div className="space-y-4 mt-6">
                      {days[activeDay].items?.map((item: any, i: number) => (
                        <div key={i} className="flex gap-4">
                          <div className="text-center w-16 flex-shrink-0">
                            <div className="text-xs text-slate-400 font-mono">{item.time}</div>
                            <div className="text-2xl mt-1">{ITEM_ICONS[item.type] || '📍'}</div>
                          </div>
                          <div className="flex-1 bg-slate-50 rounded-xl p-4">
                            <div className="flex items-start justify-between mb-1">
                              <h4 className="font-semibold text-slate-800">{item.name}</h4>
                              {item.estimatedCost > 0 && (
                                <span className="text-xs text-green-600 font-medium">{fmt(item.estimatedCost)}đ</span>
                              )}
                            </div>
                            <p className="text-slate-500 text-sm">{item.description}</p>
                            {item.address && <p className="text-slate-400 text-xs mt-1">📍 {item.address}</p>}
                            {item.tips && <p className="text-amber-600 text-xs mt-2 bg-amber-50 px-2 py-1 rounded-lg">💡 {item.tips}</p>}
                            {item.duration ? <span className="text-xs text-slate-300 mt-1 block">{item.duration} phút</span> : null}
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
