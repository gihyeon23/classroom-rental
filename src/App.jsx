import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Loading } from './components/LoadState.jsx';
import { AuthProvider, loginPath, RequireLogin, takeNext, useAuth } from './lib/auth.jsx';
import LoginPage from './pages/LoginPage.jsx';
import MyRequestsPage from './pages/MyRequestsPage.jsx';
import RequestPage from './pages/RequestPage.jsx';
import RoomStatusPage from './pages/RoomStatusPage.jsx';
import RoomTimetablePage from './pages/RoomTimetablePage.jsx';

// 관리자 화면은 신청자가 내려받지 않게 따로 나눈다
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));

// 카카오에서 막 돌아온 주소인지. Supabase가 주소를 정리하기 전에 읽어 둔다
const landing = new URLSearchParams(window.location.search);
const fromKakao = window.location.pathname === '/' && (landing.has('code') || landing.has('error'));

export default function App() {
  const [returning, setReturning] = useState(fromKakao);
  return (
    <AuthProvider>
      {returning ? <LoginReturn onDone={() => setReturning(false)} /> : <Pages />}
    </AuthProvider>
  );
}

function LoginReturn({ onDone }) {
  const { user, checking } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (checking) return;
    const next = takeNext();
    navigate(user ? next : `${loginPath(next)}&failed=1`, { replace: true });
    onDone();
  }, [checking, user, navigate, onDone]);
  return <Loading />;
}

function Pages() {
  return (
    <Routes>
      <Route path="/" element={<RoomStatusPage />} />
      <Route path="/rooms/:classroomId" element={<RoomTimetablePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/request" element={<RequireLogin><RequestPage /></RequireLogin>} />
      <Route path="/my" element={<RequireLogin><MyRequestsPage /></RequireLogin>} />
      <Route
        path="/admin/*"
        element={<RequireLogin><Suspense fallback={<Loading />}><AdminApp /></Suspense></RequireLogin>}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
