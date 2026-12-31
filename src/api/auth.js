import { supabase } from './supabase.js';

/** 로그인 상태가 정해지거나 바뀔 때마다 부른다. user가 없으면 null */
export function onUserChange(callback) {
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session ? { id: session.user.id, email: session.user.email ?? '' } : null);
  });
  return () => data.subscription.unsubscribe();
}

/** 카카오 로그인 페이지로 이동한다. 끝나면 사이트 첫 주소로 돌아온다 */
export async function signInWithKakao() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'kakao',
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
}
