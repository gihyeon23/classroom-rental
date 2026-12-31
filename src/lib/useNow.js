import { useEffect, useState } from 'react';
import { seoulNow } from './date.js';

/** 한국 시간 기준 현재 날짜와 분. 분이 바뀔 때만 다시 그린다 */
export function useNow() {
  const [now, setNow] = useState(() => seoulNow());
  useEffect(() => {
    const tick = () =>
      setNow((prev) => {
        const next = seoulNow();
        return next.date === prev.date && next.minutes === prev.minutes ? prev : next;
      });
    const id = setInterval(tick, 5000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}
