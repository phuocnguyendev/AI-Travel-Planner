'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/auth.store';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const WS_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');

/**
 * Real-time collaborative editing for a trip: joins a per-trip room, tracks how
 * many sessions are connected, receives remote itinerary changes, and pushes
 * local ones. Owner-only rooms are enforced server-side.
 */
export function useTripCollab(tripId: string, onRemoteDays: (days: any[], by: string) => void) {
  const accessToken = useAuthStore((s) => s.accessToken);
  const [peers, setPeers] = useState(1);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const cbRef = useRef(onRemoteDays);
  cbRef.current = onRemoteDays;

  useEffect(() => {
    if (!accessToken || !tripId) return;
    const socket = io(`${WS_ORIGIN}/realtime`, {
      auth: { token: accessToken },
      transports: ['websocket'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('trip:join', { tripId }, (ack: any) => {
        if (ack?.ok) { setConnected(true); setPeers(ack.peers || 1); }
      });
    });
    socket.on('trip:peer-joined', () => setPeers((p) => p + 1));
    socket.on('trip:peer-left', () => setPeers((p) => Math.max(1, p - 1)));
    socket.on('trip:days', (msg: any) => cbRef.current(msg.days, msg.by));

    return () => {
      socket.emit('trip:leave', { tripId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [accessToken, tripId]);

  const pushDays = useCallback((days: any[]) => {
    socketRef.current?.emit('trip:edit', { tripId, days });
  }, [tripId]);

  return { peers, connected, pushDays };
}
