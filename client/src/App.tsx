// client/src/App.tsx
// Root router and session bootstrap component for the React client.
// Runs a silent refresh against /api/v1/auth/refresh on page load before rendering protected routes.

import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { SocketProvider } from './providers/SocketProvider';
import { silentRefresh } from './lib/api';
import InviteJoinPage from './pages/InviteJoinPage';
import LoginPage from './pages/LoginPage';
import OAuthCallbackPage from './pages/OAuthCallbackPage';
import RegisterPage from './pages/RegisterPage';
import StatusPage from './pages/StatusPage';
import WorkspacePage from './pages/WorkspacePage';

export default function App() {
  // Guard ensures React 19 StrictMode's double-mount in dev does not trigger two refresh rotations.
  const bootRefreshStarted = useRef(false);

  useEffect(() => {
    if (bootRefreshStarted.current) {
      return;
    }
    bootRefreshStarted.current = true;
    void silentRefresh();
  }, []);

  return (
    <BrowserRouter>
      <SocketProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/auth/callback" element={<OAuthCallbackPage />} />
          <Route path="/status" element={<StatusPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<WorkspacePage />} />
            <Route path="/channels/:serverId" element={<WorkspacePage />} />
            <Route path="/channels/:serverId/:channelId" element={<WorkspacePage />} />
            <Route path="/invite" element={<InviteJoinPage />} />
            <Route path="/invite/:code" element={<InviteJoinPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </SocketProvider>
    </BrowserRouter>
  );
}
