'use client';
import { useState, useRef, useEffect } from 'react';
import { useRealtime } from '@/hooks/useRealtime';

export function NotificationBell() {
  const { connected, items, unread, markSeen } = useRealtime();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const toggle = () => {
    setOpen((o) => !o);
    if (!open) markSeen();
  };

  return (
    <div ref={ref} className="relative">
      <button onClick={toggle} className="relative p-1 text-slate-500 hover:text-sky-600 transition" title={connected ? 'Real-time đang kết nối' : 'Đang kết nối...'}>
        <span className="text-xl">🔔</span>
        <span className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-300'}`} />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-2xl shadow-lg border border-slate-100 overflow-hidden z-50">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <span className="font-semibold text-slate-700 text-sm">Thông báo</span>
            <span className={`text-xs ${connected ? 'text-emerald-600' : 'text-slate-400'}`}>
              {connected ? '● Live' : '○ Offline'}
            </span>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-10 text-center text-slate-400 text-sm">Chưa có thông báo</div>
            ) : (
              items.map((n, i) => (
                <div key={i} className="px-4 py-3 border-b border-slate-50 hover:bg-slate-50">
                  <div className="font-medium text-slate-700 text-sm">{n.title}</div>
                  <div className="text-slate-500 text-sm">{n.body}</div>
                  {n.createdAt && <div className="text-slate-300 text-xs mt-1">{new Date(n.createdAt).toLocaleTimeString('vi-VN')}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
