import { ChevronLeft, ChevronRight } from 'lucide-react';
import DateMark from '../components/DateMark.jsx';
import styles from './admin.module.css';

export default function DateNav({ mark, title, sub, unit, onMove, onToday }) {
  return (
    <div className={styles.dateNav}>
      <DateMark day={mark} />
      <div aria-live="polite">
        <p className={styles.dateTitle}>{title}</p>
        <p className={styles.dateSub}>{sub}</p>
      </div>
      <div className={styles.arrows}>
        <button type="button" aria-label={`이전 ${unit}`} onClick={() => onMove(-1)}>
          <ChevronLeft size={20} strokeWidth={2.5} />
        </button>
        <button type="button" aria-label={`다음 ${unit}`} onClick={() => onMove(1)}>
          <ChevronRight size={20} strokeWidth={2.5} />
        </button>
      </div>
      <button type="button" className={styles.today} onClick={onToday}>
        오늘
      </button>
    </div>
  );
}
