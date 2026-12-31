import DateMark from './DateMark.jsx';
import { dateParts, formatDate } from '../lib/date.js';
import styles from './BookingSummary.module.css';

export default function BookingSummary({ roomNumber, booking, children }) {
  return (
    <div className={styles.box}>
      <DateMark day={dateParts(booking.date).day} />
      <div>
        <p className={styles.room}>{roomNumber ? `${roomNumber}호` : '\u00a0'}</p>
        <p className={styles.time}>
          {formatDate(booking.date)} {booking.start}~{booking.end}
        </p>
      </div>
      {children && <div className={styles.action}>{children}</div>}
    </div>
  );
}
