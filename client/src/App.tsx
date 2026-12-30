// client/src/App.tsx
// Root router and session bootstrap component for the React client.
// Runs a silent refresh against /api/v1/auth/refresh on page load before rendering protected routes.

import { useEffect, useRef } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import { silentRefresh } from './lib/api';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import OAuthCallbackPage from './pages/OAuthCallbackPage';
import RegisterPage from './pages/RegisterPage';
import StatusPage from './pages/StatusPage';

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
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />
        <Route path="/status" element={<StatusPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<HomePage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
