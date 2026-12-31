import { toTime } from '../lib/date.js';
import { CLOSE, KIND_LABEL, OPEN } from '../lib/schedule.js';
import styles from './DayBar.module.css';

const percent = (minutes) => `${((minutes - OPEN) / (CLOSE - OPEN)) * 100}%`;

/** 09~22시 하루 일정 막대. hours는 아래에 적을 시각 */
export default function DayBar({ events, hours, large = false }) {
  const summary = events.map((e) => `${KIND_LABEL[e.kind]} ${toTime(e.start)}~${toTime(e.end)}`).join(', ');
  return (
    <>
      <div
        className={`${styles.bar} ${large ? styles.large : ''}`}
        role="img"
        aria-label={`하루 일정: ${summary || '없음'}`}
      >
        {events.map((e) => (
          <span
            key={e.start}
            className={`${styles.event} ${styles[e.kind]}`}
            style={{ left: percent(e.start), width: `calc(${percent(e.end)} - ${percent(e.start)})` }}
          />
        ))}
      </div>
      <div className={styles.axis} aria-hidden="true">
        {hours.map((h) => (
          <span key={h} style={{ left: percent(h * 60) }}>
            {h}시
          </span>
        ))}
      </div>
    </>
  );
}
