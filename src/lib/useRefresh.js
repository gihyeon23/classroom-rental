import { useEffect } from 'react';

/** 관리자 PC는 화면을 켜 두므로 1분마다, 그리고 다시 볼 때 새로 불러온다 */
export function useRefresh(retry) {
  useEffect(() => {
    const refresh = () => !document.hidden && retry();
    const id = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [retry]);
}
