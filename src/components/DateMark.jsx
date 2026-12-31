import styles from './DateMark.module.css';

/** 모서리 표시가 있는 큰 날짜 숫자 */
export default function DateMark({ day }) {
  return (
    <span className={styles.mark} aria-hidden="true">
      {day}
    </span>
  );
}
