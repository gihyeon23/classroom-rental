import styles from './LoadState.module.css';

export function Loading() {
  return (
    <p className={styles.box} role="status">
      불러오는 중이에요
    </p>
  );
}

export function LoadError({ onRetry }) {
  return (
    <div className={styles.box} role="alert">
      <p className={styles.error}>불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>
      <button type="button" className={styles.retry} onClick={onRetry}>
        다시 시도
      </button>
    </div>
  );
}

export function Empty({ children }) {
  return <p className={styles.box}>{children}</p>;
}
