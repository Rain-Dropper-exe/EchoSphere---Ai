// client/src/providers/socketContext.ts
// Shared React context and hook for accessing the authenticated Socket.IO client instance.
// Kept in a separate file from SocketProvider.tsx so Vite React Fast Refresh works cleanly.

import { createContext, useContext } from 'react';
import type { Socket } from 'socket.io-client';

export interface SocketContextValue {
  socket: Socket | null;
  isConnected: boolean;
  // Increments every time the socket reconnects after dropping, letting MessagePane catch up.
  reconnectCount: number;
}

export const SocketContext = createContext<SocketContextValue>({
  socket: null,
  isConnected: false,
  reconnectCount: 0,
});

export function useSocket(): SocketContextValue {
  return useContext(SocketContext);
}
