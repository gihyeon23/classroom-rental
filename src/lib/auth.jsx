import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { isAdmin } from '../api/admin.js';
import { onUserChange } from '../api/auth.js';
import { Loading } from '../components/LoadState.jsx';
import { useLoad } from './useLoad.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // undefined: 확인 중, null: 로그인 안 함
  const [user, setUser] = useState(undefined);
  useEffect(
    () =>
      onUserChange((next) =>
        // 토큰만 새로 받았을 때 화면을 다시 불러오지 않는다
        setUser((prev) => (prev && next && prev.id === next.id && prev.email === next.email ? prev : next)),
      ),
    [],
  );
  const value = useMemo(() => ({ user, checking: user === undefined }), [user]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

/** 관리자인지. 확인하지 못하면 data가 비어 있다 */
export function useAdmin() {
  const userId = useAuth().user?.id;
  const load = useCallback(async () => (userId ? isAdmin() : false), [userId]);
  return useLoad(load);
}

export function RequireLogin({ children }) {
  const { user, checking } = useAuth();
  const location = useLocation();
  if (checking) return <Loading />;
  if (!user) return <Navigate to={loginPath(location.pathname + location.search)} replace />;
  return children;
}

export const loginPath = (next) => `/login?next=${encodeURIComponent(next)}`;

/** 로그인 뒤 돌아갈 주소. 다른 사이트로 나가는 주소는 쓰지 않는다 */
export const safeNext = (next) => (/^\/(?![/\\])[^\\\s]*$/.test(next ?? '') ? next : '/');

// 카카오에 다녀오는 동안 돌아갈 주소를 이 탭에만 적어 둔다
const KEY = 'login-next';
export const rememberNext = (next) => sessionStorage.setItem(KEY, next);
export function takeNext() {
  const next = safeNext(sessionStorage.getItem(KEY));
  sessionStorage.removeItem(KEY);
  return next;
}
