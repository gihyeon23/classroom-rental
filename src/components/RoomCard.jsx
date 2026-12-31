import { Link } from 'react-router-dom';
import { timetablePath } from '../lib/booking.js';
import { roomStatus } from '../lib/schedule.js';
import DayBar from './DayBar.jsx';
import styles from './RoomCard.module.css';

const HOURS = [9, 12, 15, 18, 22];

export default function RoomCard({ room, day, date, now, mode }) {
  const status = roomStatus(day, date, now);

  return (
    <Link to={timetablePath(room.id, { date }, mode)} className={styles.card}>
      <div className={styles.head}>
        <h2 className={styles.room}>{room.roomNumber}호</h2>
        <span className={styles.capacity}>{room.capacity}명</span>
        {status.label && <span className={`${styles.label} ${styles[status.tone]}`}>{status.label}</span>}
      </div>
      <p className={styles.text}>{status.text}</p>
      <div className={styles.bar}>
        <DayBar events={day.events} hours={HOURS} />
      </div>
    </Link>
  );
}
