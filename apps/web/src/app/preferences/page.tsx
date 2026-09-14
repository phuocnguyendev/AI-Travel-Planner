'use client';
import { useState, useEffect } from 'react';
import { Navbar } from '@/components/navbar';
import { usePreferences, useUpdatePreferences } from '@/hooks/usePreferences';

const INTERESTS = ['Ẩm thực', 'Biển', 'Thiên nhiên', 'Văn hóa', 'Lịch sử', 'Mua sắm', 'Về đêm', 'Chụp ảnh'];
const STYLES = ['relax', 'adventure', 'luxury', 'budget', 'family', 'romantic'];
const INTENSITY = ['low', 'medium', 'high'];
const TRANSPORT = ['walking', 'car', 'transit'];

export default function PreferencesPage() {
  const { data, isLoading } = usePreferences();
  const update = useUpdatePreferences();
  const [form, setForm] = useState<any>({ interests: [], transportPreference: [], foodRestrictions: [] });
  const [saved, setSaved] = useState(false);

  useEffect(() => { if (data) setForm({ interests: [], transportPreference: [], foodRestrictions: [], ...data }); }, [data]);

  const toggle = (key: string, val: string) =>
    setForm((f: any) => ({ ...f, [key]: (f[key] || []).includes(val) ? f[key].filter((x: string) => x !== val) : [...(f[key] || []), val] }));

  const save = async () => {
    await update.mutateAsync({
      travelStyle: form.travelStyle, interests: form.interests, intensity: form.intensity,
      walkingTolerance: form.walkingTolerance ? Number(form.walkingTolerance) : undefined,
      wakeTime: form.wakeTime, transportPreference: form.transportPreference,
      foodRestrictions: form.foodRestrictions, hotelPreference: form.hotelPreference, budgetStyle: form.budgetStyle,
    });
    setSaved(true); setTimeout(() => setSaved(false), 2500);
  };

  if (isLoading) return <div className="min-h-screen flex items-center justify-center text-slate-400">Đang tải...</div>;

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50 py-10 px-6">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-2xl font-bold text-slate-800 mb-1">Sở thích du lịch</h1>
          <p className="text-slate-400 text-sm mb-6">Hồ sơ này giúp AI lập kế hoạch &amp; gợi ý sát ý bạn hơn.</p>

          <div className="bg-white rounded-2xl shadow-sm p-6 space-y-5">
            <Field label="Phong cách">
              <div className="flex flex-wrap gap-2">
                {STYLES.map((s) => (
                  <button key={s} onClick={() => setForm((f: any) => ({ ...f, travelStyle: s }))}
                    className={`px-3 py-1.5 rounded-full text-sm ${form.travelStyle === s ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{s}</button>
                ))}
              </div>
            </Field>

            <Field label="Sở thích">
              <div className="flex flex-wrap gap-2">
                {INTERESTS.map((i) => (
                  <button key={i} onClick={() => toggle('interests', i)}
                    className={`px-3 py-1.5 rounded-full text-sm ${(form.interests || []).includes(i) ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{i}</button>
                ))}
              </div>
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field label="Đi bộ tối đa (km/ngày)">
                <input type="number" value={form.walkingTolerance || ''} onChange={(e) => setForm((f: any) => ({ ...f, walkingTolerance: e.target.value }))}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              </Field>
              <Field label="Giờ dậy sớm nhất">
                <input type="time" value={form.wakeTime || ''} onChange={(e) => setForm((f: any) => ({ ...f, wakeTime: e.target.value }))}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2" />
              </Field>
            </div>

            <Field label="Cường độ">
              <div className="flex gap-2">
                {INTENSITY.map((i) => (
                  <button key={i} onClick={() => setForm((f: any) => ({ ...f, intensity: i }))}
                    className={`flex-1 py-2 rounded-xl text-sm ${form.intensity === i ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{i}</button>
                ))}
              </div>
            </Field>

            <Field label="Phương tiện ưu tiên">
              <div className="flex gap-2">
                {TRANSPORT.map((t) => (
                  <button key={t} onClick={() => toggle('transportPreference', t)}
                    className={`px-3 py-1.5 rounded-full text-sm ${(form.transportPreference || []).includes(t) ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{t}</button>
                ))}
              </div>
            </Field>

            <button onClick={save} disabled={update.isPending}
              className="w-full bg-sky-600 text-white py-3 rounded-xl font-semibold hover:bg-sky-700 disabled:opacity-50">
              {update.isPending ? 'Đang lưu...' : saved ? '✅ Đã lưu' : 'Lưu sở thích'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-sm font-medium text-slate-700 block mb-2">{label}</label>
      {children}
    </div>
  );
}
