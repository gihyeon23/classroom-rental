import { useCallback, useEffect, useState } from 'react';

/** load는 useCallback으로 감싸서 넘긴다. load가 바뀌면 다시 불러온다 */
export function useLoad(load) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({});

  useEffect(() => {
    let stale = false;
    load().then(
      (data) => !stale && setResult({ load, attempt, data }),
      () =>
        !stale &&
        // 새로고침만 실패하면 보던 내용을 그대로 둔다
        setResult((prev) =>
          prev.load === load && 'data' in prev ? { ...prev, attempt } : { load, attempt, failed: true },
        ),
    );
    return () => {
      stale = true;
    };
  }, [load, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // 이전 날짜의 결과를 새 날짜의 결과로 보여주지 않는다
  const current = result.load === load && ('data' in result || result.attempt === attempt);
  return {
    status: !current ? 'loading' : result.failed ? 'error' : 'ready',
    data: current ? result.data : undefined,
    retry,
  };
}
