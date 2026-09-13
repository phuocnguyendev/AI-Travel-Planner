'use client';
import { useState, useRef, useEffect } from 'react';
import { Navbar } from '@/components/navbar';
import { useAuthStore } from '@/store/auth.store';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

interface Msg {
  role: 'user' | 'assistant';
  content: string;
}

export default function ChatPage() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const accessToken = useAuthStore((s) => s.accessToken);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || streaming) return;
    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { role: 'user', content: text }, { role: 'assistant', content: '' }]);
    setInput('');
    setStreaming(true);

    try {
      const res = await fetch(`${API_URL}/ai/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ message: text, history }),
      });
      if (!res.ok || !res.body) throw new Error('stream failed');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // Parse complete SSE events (separated by a blank line).
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const evt of events) {
          const line = evt.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          const json = line.slice(5).trim();
          if (!json) continue;
          try {
            const { delta } = JSON.parse(json);
            if (delta) {
              setMessages((prev) => {
                const copy = [...prev];
                copy[copy.length - 1] = { role: 'assistant', content: copy[copy.length - 1].content + delta };
                return copy;
              });
            }
          } catch { /* ignore keep-alive/non-json */ }
        }
      }
    } catch {
      setMessages((prev) => {
        const copy = [...prev];
        const last = copy[copy.length - 1];
        if (last?.role === 'assistant' && !last.content) copy[copy.length - 1] = { role: 'assistant', content: '⚠️ Lỗi khi kết nối. Bạn đã đăng nhập chưa?' };
        return copy;
      });
    } finally {
      setStreaming(false);
    }
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <div className="max-w-3xl w-full mx-auto flex-1 flex flex-col px-4 py-6">
          <h1 className="text-2xl font-bold text-slate-800 mb-1">Trợ lý du lịch AI</h1>
          <p className="text-slate-400 text-sm mb-4">Phản hồi được stream từng chữ (SSE + Gemini)</p>

          <div className="flex-1 space-y-4 overflow-y-auto pb-4">
            {messages.length === 0 && (
              <div className="text-center text-slate-400 py-20">
                Hỏi tôi bất cứ điều gì về du lịch Việt Nam ✈️
                <div className="mt-3 text-sm">Ví dụ: &quot;Gợi ý lịch trình 3 ngày ở Đà Nẵng&quot;</div>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] px-4 py-3 rounded-2xl whitespace-pre-wrap ${m.role === 'user' ? 'bg-sky-600 text-white' : 'bg-white text-slate-700 shadow-sm'}`}>
                  {m.content || (streaming && i === messages.length - 1 ? <span className="inline-block animate-pulse">▍</span> : '')}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          <div className="flex gap-2 pt-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') send(); }}
              placeholder="Nhập câu hỏi..."
              disabled={streaming}
              className="flex-1 px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
            <button
              onClick={send}
              disabled={streaming || !input.trim()}
              className="px-6 py-3 bg-sky-600 text-white rounded-xl font-medium hover:bg-sky-700 transition disabled:opacity-40"
            >
              {streaming ? '...' : 'Gửi'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
