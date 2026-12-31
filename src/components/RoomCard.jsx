import { Link } from 'react-router-dom';
import { timetablePath } from '../lib/booking.js';
import { toTime } from '../lib/date.js';
import { CLOSE, KIND_LABEL, OPEN, roomStatus } from '../lib/schedule.js';
import styles from './RoomCard.module.css';

const HOURS = [9, 12, 15, 18, 22];
const percent = (minutes) => `${((minutes - OPEN) / (CLOSE - OPEN)) * 100}%`;

export default function RoomCard({ room, day, date, now, mode }) {
  const status = roomStatus(day, date, now);
  const summary = day.events.map((e) => `${KIND_LABEL[e.kind]} ${toTime(e.start)}~${toTime(e.end)}`).join(', ');

  return (
    <Link to={timetablePath(room.id, { date }, mode)} className={styles.card}>
      <div className={styles.head}>
        <h2 className={styles.room}>{room.roomNumber}호</h2>
        <span className={styles.capacity}>{room.capacity}명</span>
        {status.label && <span className={`${styles.label} ${styles[status.tone]}`}>{status.label}</span>}
      </div>
      <p className={styles.text}>{status.text}</p>
      <div className={styles.bar} role="img" aria-label={`하루 일정: ${summary || '없음'}`}>
        {day.events.map((e) => (
          <span
            key={e.start}
            className={`${styles.event} ${styles[e.kind]}`}
            style={{ left: percent(e.start), width: `calc(${percent(e.end)} - ${percent(e.start)})` }}
          />
        ))}
      </div>
      <div className={styles.axis} aria-hidden="true">
        {HOURS.map((h) => (
          <span key={h} style={{ left: percent(h * 60) }}>
            {h}시
          </span>
        ))}
      </div>
    </Link>
  );
}
