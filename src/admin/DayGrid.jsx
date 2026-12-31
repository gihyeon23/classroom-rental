import { Link } from 'react-router-dom';
import { toMinutes } from '../lib/date.js';
import { CLOSE, OPEN } from '../lib/schedule.js';
import styles from './DayGrid.module.css';

const HOURS = Array.from({ length: (CLOSE - OPEN) / 60 }, (_, i) => OPEN / 60 + i);
const percent = (minutes) => ((Math.min(Math.max(minutes, OPEN), CLOSE) - OPEN) / (CLOSE - OPEN)) * 100;

export const place = ({ start, end }) => {
  const left = percent(toMinutes(start));
  return { left: `${left}%`, width: `${percent(toMinutes(end)) - left}%` };
};

/** 강의실별 하루 시간표 */
export default function DayGrid({ rooms, classes, reservations }) {
  return (
    <div className={styles.grid}>
      <div className={styles.hours} aria-hidden="true">
        {HOURS.map((h) => (
          <span key={h}>{h}시</span>
        ))}
      </div>
      {rooms.map((room) => (
        <section key={room.id} className={styles.row} aria-label={`${room.roomNumber}호`}>
          <h3>{room.roomNumber}호</h3>
          <div className={styles.lane}>
            {classes
              .filter((c) => c.classroomId === room.id)
              .map((c) => (
                <div key={c.start} className={styles.slot} style={place(c)} title={`${c.title} ${c.start}~${c.end}`}>
                  <div className={`${styles.block} ${styles.CLASS}`}>{c.title}</div>
                </div>
              ))}
            {reservations
              .filter((r) => r.classroomId === room.id)
              .map((r) => (
                <Reservation key={r.id} reservation={r} />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Reservation({ reservation: r }) {
  const pending = r.status === 'PENDING';
  const props = { className: styles.slot, style: place(r), title: `${r.name} ${r.start}~${r.end}` };
  const block = (
    <div className={`${styles.block} ${styles[r.status]}`}>
      {r.name}
      {pending && <span>승인 대기</span>}
    </div>
  );
  if (!pending) return <div {...props}>{block}</div>;
  return (
    <Link to={`/admin/requests?id=${r.id}`} {...props}>
      {block}
    </Link>
  );
}
