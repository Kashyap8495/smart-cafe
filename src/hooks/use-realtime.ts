'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { api } from '@/lib/api-client';

export interface LiveEvent {
  id: string;
  event: string;
  data: Record<string, unknown>;
}

/**
 * Subscribes to realtime events and refetches the given queries. Database state is re-read after every
 * (re)connect, so missed events cannot leave the screen stale. `connected` drives the polling fallback.
 */
export function useRealtime(tokenPath: string | null, queryKeys: string[], onEvent?: (e: LiveEvent) => void, subscriptionKey = '') {
  const client = useQueryClient();
  const [connected, setConnected] = useState(false);

  const refresh = useEffectEvent(() => {
    for (const key of queryKeys) void client.invalidateQueries({ queryKey: [key] });
  });
  const handle = useEffectEvent((e: LiveEvent) => {
    refresh();
    onEvent?.(e);
  });

  useEffect(() => {
    // No separate realtime server configured (or the URL is this very site): skip the socket and rely on polling.
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;
    if (!tokenPath || !socketUrl || new URL(socketUrl, window.location.origin).origin === window.location.origin) return;
    const seen = new Set<string>();
    const socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      auth: (cb) => {
        api<{ token: string }>(tokenPath).then(
          ({ token }) => cb({ token }),
          () => cb({ token: '' }),
        );
      },
      reconnectionDelayMax: 10_000,
    });
    socket.on('connect', () => {
      setConnected(true);
      refresh();
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', () => {
      setConnected(false);
      // A rejected token does not retry automatically.
      if (!socket.active) setTimeout(() => socket.connect(), 8_000);
    });
    socket.on('event', (e: LiveEvent) => {
      if (seen.has(e.id)) return;
      seen.add(e.id);
      if (seen.size > 500) seen.clear();
      handle(e);
    });
    return () => {
      socket.disconnect();
      setConnected(false);
    };
  }, [tokenPath, subscriptionKey]);

  return { connected, pollMs: connected ? 45_000 : 5_000 };
}
