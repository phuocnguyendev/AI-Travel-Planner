'use client';
import Link from 'next/link';
import { useAuthStore } from '@/store/auth.store';
import { useLogout } from '@/hooks/useAuth';
import { NotificationBell } from '@/components/NotificationBell';

export function Navbar() {
  const user = useAuthStore((s) => s.user);
  const logout = useLogout();

  return (
    <nav className="bg-white border-b border-slate-100 sticky top-0 z-50">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
        <Link href="/" className="text-xl font-bold text-sky-600">✈️ Vietnam Travel AI</Link>
        <div className="flex items-center gap-6">
          <Link href="/destinations" className="text-slate-600 hover:text-sky-600 transition text-sm font-medium">Diem den</Link>
          <Link href="/search" className="text-slate-600 hover:text-sky-600 transition text-sm font-medium">🔍 Tìm kiếm</Link>
          <Link href="/agent" className="text-slate-600 hover:text-sky-600 transition text-sm font-medium">🧠 AI Agent</Link>
          {user ? (
            <>
              <Link href="/chat" className="text-slate-600 hover:text-sky-600 transition text-sm font-medium">💬 Chat AI</Link>
              <Link href="/preferences" className="text-slate-600 hover:text-sky-600 transition text-sm font-medium">⚙️ Sở thích</Link>
              <Link href="/trips" className="text-slate-600 hover:text-sky-600 transition text-sm font-medium">Chuyen di</Link>
              <NotificationBell />
              <button
                onClick={() => logout.mutate()}
                className="text-sm text-slate-500 hover:text-red-500 transition"
              >
                Dang xuat
              </button>
              <div className="w-8 h-8 rounded-full bg-sky-100 flex items-center justify-center text-sky-700 font-bold text-sm">
                {(user.name?.[0] ?? '?').toUpperCase()}
              </div>
            </>
          ) : (
            <>
              <Link href="/auth/login" className="text-sm text-slate-600 hover:text-sky-600 transition font-medium">Dang nhap</Link>
              <Link href="/auth/register" className="bg-sky-600 text-white text-sm px-4 py-2 rounded-full font-medium hover:bg-sky-700 transition">Dang ky</Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
