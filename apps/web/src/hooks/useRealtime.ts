'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/auth.store';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const WS_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');

export interface RealtimeNotification {
  id?: string;
  title: string;
  body: string;
  type?: string;
  createdAt?: string;
  system?: boolean;
}

/**
 * Connects to the /realtime WebSocket namespace and collects incoming
 * notifications (user-scoped) and system broadcasts in real time.
 */
export function useRealtime() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [connected, setConnected] = useState(false);
  const [items, setItems] = useState<RealtimeNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (!accessToken) return;
    const socket = io(`${WS_ORIGIN}/realtime`, {
      auth: { token: accessToken },
      transports: ['websocket'],
      reconnectionAttempts: 5,
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('notification', (n: any) => {
      setItems((prev) => [{ ...n }, ...prev].slice(0, 30));
      setUnread((u) => u + 1);
    });

    socket.on('system:update', (n: any) => {
      setItems((prev) => [{ title: '🛰️ Hệ thống', body: n.message, system: true, createdAt: n.at }, ...prev].slice(0, 30));
      setUnread((u) => u + 1);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [accessToken]);

  const markSeen = useCallback(() => setUnread(0), []);

  return { connected, items, unread, markSeen };
}
