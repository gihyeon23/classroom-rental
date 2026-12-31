import { useState } from 'react';
import { Link, Navigate, NavLink, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import { signOut } from '../api/auth.js';
import { LoadError, Loading } from '../components/LoadState.jsx';
import { loginPath, useAdmin, useAuth } from '../lib/auth.jsx';
import CalendarPage from './CalendarPage.jsx';
import DayPage from './DayPage.jsx';
import RequestsPage from './RequestsPage.jsx';
import UploadPage from './UploadPage.jsx';
import styles from './AdminApp.module.css';

export default function AdminApp() {
  const { status, data, retry } = useAdmin();
  if (status === 'loading') return <Loading />;
  if (status === 'error') return <LoadError onRetry={retry} />;
  if (!data) return <NoPermission />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<CalendarPage />} />
        <Route path="requests" element={<RequestsPage />} />
        <Route path="day" element={<DayPage />} />
        <Route path="upload" element={<UploadPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}

function useSignOut() {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const leave = async () => {
    setFailed(false);
    try {
      await signOut();
      navigate(loginPath('/admin'), { replace: true });
    } catch {
      setFailed(true);
    }
  };
  return { leave, failed };
}

function Layout() {
  const { leave, failed } = useSignOut();
  return (
    <div className={styles.layout}>
      <aside className={styles.side}>
        <p className={styles.brand}>강의실 관리</p>
        <nav className={styles.menu}>
          <NavLink to="/admin" end>
            달력
          </NavLink>
          <NavLink to="/admin/requests">신청 관리</NavLink>
          <NavLink to="/admin/day">시간표</NavLink>
          <NavLink to="/admin/upload">시간표 업로드</NavLink>
        </nav>
        <div className={styles.bottom}>
          <Link to="/">사용자 화면 보기</Link>
          <button type="button" onClick={leave}>
            로그아웃
          </button>
          {failed && <p role="alert">로그아웃하지 못했어요.</p>}
        </div>
      </aside>
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}

function NoPermission() {
  const { user } = useAuth();
  const { leave, failed } = useSignOut();
  return (
    <main className={styles.denied}>
      <h1>관리자만 볼 수 있어요</h1>
      <p className={styles.deniedText}>
        학과 사무실에서 일한다면 담당자에게
        <br />
        아래 이메일을 관리자로 등록해 달라고 하세요.
      </p>
      <p className={styles.account}>
        로그인한 계정 <strong>{user.email || '이메일 없음'}</strong>
      </p>
      <div className={styles.deniedButtons}>
        <button type="button" onClick={leave}>
          다른 계정으로 로그인
        </button>
        <Link to="/">사용자 화면으로</Link>
      </div>
      {failed && <p role="alert">로그아웃하지 못했어요. 다시 시도해 주세요.</p>}
    </main>
  );
}
