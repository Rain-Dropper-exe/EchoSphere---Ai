// client/src/providers/SocketProvider.tsx
// React Context managing the authenticated Socket.IO client connection for V4 real-time features.
// Connects with the in-memory JWT access token, sends presence heartbeats, handles auth refresh on
// connect_error, and exposes reconnectCount so views can refetch missed messages after reconnect.

// socket.io-client provides automatic reconnection, room messaging, and WebSocket transport with
// HTTP long-polling fallback. We keep one shared socket per authenticated browser tab.
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_EVENTS } from '@discord/shared';
import { API_BASE_URL, silentRefresh } from '../lib/api';
import { useAuthStore } from '../stores/authStore';

// Matches the server's Redis presence TTL refresh window (keeps this tab marked online).
const PRESENCE_HEARTBEAT_INTERVAL_MS = 20_000;

interface SocketContextValue {
  socket: Socket | null;
  isConnected: boolean;
  // Increments every time the socket reconnects after dropping, letting MessagePane catch up.
  reconnectCount: number;
}

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  isConnected: false,
  reconnectCount: 0,
});

export function SocketProvider({ children }: { children: ReactNode }) {
  const accessToken = useAuthStore((state) => state.accessToken);
  const status = useAuthStore((state) => state.status);

  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [reconnectCount, setReconnectCount] = useState(0);
  const hasConnectedOnce = useRef(false);

  useEffect(() => {
    if (status !== 'authenticated' || !accessToken) {
      setSocket(null);
      setIsConnected(false);
      hasConnectedOnce.current = false;
      return;
    }

    // Empty API_BASE_URL connects to the current origin (proxied via Vite /socket.io in dev).
    const url = API_BASE_URL || window.location.origin;
    const nextSocket = io(url, {
      auth: { token: accessToken },
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });

    setSocket(nextSocket);

    const onConnect = () => {
      setIsConnected(true);
      if (hasConnectedOnce.current) {
        setReconnectCount((count) => count + 1);
      } else {
        hasConnectedOnce.current = true;
      }
      nextSocket.emit(SOCKET_EVENTS.PRESENCE_HEARTBEAT);
    };

    const onDisconnect = () => {
      setIsConnected(false);
    };

    const onConnectError = () => {
      setIsConnected(false);
      // Access token may have expired — attempt a silent cookie refresh so the next retry succeeds.
      void silentRefresh();
    };

    nextSocket.on('connect', onConnect);
    nextSocket.on('disconnect', onDisconnect);
    nextSocket.on('connect_error', onConnectError);

    const heartbeatTimer = window.setInterval(() => {
      if (nextSocket.connected) {
        nextSocket.emit(SOCKET_EVENTS.PRESENCE_HEARTBEAT);
      }
    }, PRESENCE_HEARTBEAT_INTERVAL_MS);

    return () => {
      window.clearInterval(heartbeatTimer);
      nextSocket.off('connect', onConnect);
      nextSocket.off('disconnect', onDisconnect);
      nextSocket.off('connect_error', onConnectError);
      nextSocket.disconnect();
      setIsConnected(false);
    };
  }, [accessToken, status]);

  return (
    <SocketContext.Provider value={{ socket, isConnected, reconnectCount }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket(): SocketContextValue {
  return useContext(SocketContext);
}
