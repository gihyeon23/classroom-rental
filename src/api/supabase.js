import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  { auth: { flowType: 'pkce' } },
);

/** DB 함수가 한국어로 알려준 이유는 그대로, 나머지는 공통 문구로 바꾼다 */
export function errorMessage(error) {
  return /[가-힣]/.test(error?.message ?? '') ? error.message : '처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
}
