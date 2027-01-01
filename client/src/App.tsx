// client/src/App.tsx
// Root router and session bootstrap for EchoSphere.
// Wires nested routes (/home, /home/dm/:roomId, /s/:spaceId/r/:roomId, settings, /dev/ui),
// silent refresh on load, OS theme sync, TooltipProvider, and Sonner Toaster.

import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { silentRefresh } from './lib/api';
import InviteJoinPage from './pages/InviteJoinPage';
import LoginPage from './pages/LoginPage';
import OAuthCallbackPage from './pages/OAuthCallbackPage';
import RegisterPage from './pages/RegisterPage';
import StatusPage from './pages/StatusPage';
import UiGalleryPage from './pages/UiGalleryPage';
import WorkspacePage from './pages/WorkspacePage';
import { SocketProvider } from './providers/SocketProvider';
import { useThemeStore } from './stores/themeStore';
import { Toaster, TooltipProvider } from './ui';

function LegacyChannelRedirect() {
  const { serverId, channelId } = useParams();
  if (!serverId) return <Navigate to="/home" replace />;
  return (
    <Navigate to={channelId ? `/s/${serverId}/r/${channelId}` : `/s/${serverId}`} replace />
  );
}

export default function App() {
  const bootRefreshStarted = useRef(false);
  const syncSystemTheme = useThemeStore((s) => s.syncSystemTheme);

  useEffect(() => {
    if (bootRefreshStarted.current) return;
    bootRefreshStarted.current = true;
    void silentRefresh();
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handler = () => syncSystemTheme();
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [syncSystemTheme]);

  return (
    <TooltipProvider delayDuration={250}>
      <BrowserRouter>
        <SocketProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/auth/callback" element={<OAuthCallbackPage />} />
            <Route path="/status" element={<StatusPage />} />
            <Route path="/dev/ui" element={<UiGalleryPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<WorkspacePage />} />
              <Route path="/home" element={<WorkspacePage />} />
              <Route path="/home/dm/:roomId" element={<WorkspacePage />} />
              <Route path="/s/:spaceId" element={<WorkspacePage />} />
              <Route path="/s/:spaceId/r/:roomId" element={<WorkspacePage />} />
              <Route path="/s/:spaceId/settings/:tab?" element={<WorkspacePage />} />
              <Route path="/settings/:tab?" element={<WorkspacePage />} />
              <Route path="/invite" element={<InviteJoinPage />} />
              <Route path="/invite/:code" element={<InviteJoinPage />} />
              <Route path="/channels/:serverId" element={<LegacyChannelRedirect />} />
              <Route path="/channels/:serverId/:channelId" element={<LegacyChannelRedirect />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SocketProvider>
      </BrowserRouter>
      <Toaster />
    </TooltipProvider>
  );
}
