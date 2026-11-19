import { useCallback, useEffect, useRef, useState } from 'react';
import { ServerMessage, type HubStatus, type LiveEvent } from '@livearena/shared';

export interface FeedItem {
  event: LiveEvent;
  filtered: boolean;
}

const MAX_EVENTS = 500;

/** Kết nối WS role=dashboard: nhận status và luồng sự kiện real-time, tự kết nối lại. */
export function useLive(token: string | null) {
  const [status, setStatus] = useState<HubStatus | null>(null);
  const [events, setEvents] = useState<FeedItem[]>([]);
  const [connected, setConnected] = useState(false);
  const buffer = useRef<FeedItem[]>([]);

  useEffect(() => {
    if (!token) return;
    let ws: WebSocket | null = null;
    let stopped = false;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    // Gom sự kiện và cập nhật React tối đa 5 lần/giây để không giật khi live đông.
    const flush = setInterval(() => {
      if (!buffer.current.length) return;
      const batch = buffer.current;
      buffer.current = [];
      setEvents((prev) => [...batch.reverse(), ...prev].slice(0, MAX_EVENTS));
    }, 200);

    const connect = () => {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${location.host}/ws?role=dashboard&token=${encodeURIComponent(token)}`);
      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
      };
      ws.onmessage = (ev) => {
        let data: unknown;
        try {
          data = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        const parsed = ServerMessage.safeParse(data);
        if (!parsed.success) return;
        const msg = parsed.data;
        if (msg.kind === 'status') setStatus(msg.payload);
        else if (msg.kind === 'event') buffer.current.push(msg.payload);
      };
      ws.onclose = () => {
        setConnected(false);
        if (stopped) return;
        retry = setTimeout(connect, Math.min(10_000, 500 * 2 ** attempt++));
      };
    };
    connect();
    return () => {
      stopped = true;
      clearInterval(flush);
      clearTimeout(retry);
      ws?.close();
    };
  }, [token]);

  const clearEvents = useCallback(() => setEvents([]), []);
  return { status, setStatus, events, clearEvents, connected };
}
