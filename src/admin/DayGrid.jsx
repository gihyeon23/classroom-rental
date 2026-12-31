import { Link } from 'react-router-dom';
import { toMinutes, toTime } from '../lib/date.js';
import { buildDay, CLOSE, OPEN } from '../lib/schedule.js';
import styles from './DayGrid.module.css';

const HOURS = Array.from({ length: (CLOSE - OPEN) / 60 }, (_, i) => OPEN / 60 + i);
const percent = (minutes) => ((Math.min(Math.max(minutes, OPEN), CLOSE) - OPEN) / (CLOSE - OPEN)) * 100;

const place = ({ start, end }) => {
  const left = percent(toMinutes(start));
  return { left: `${left}%`, width: `${percent(toMinutes(end)) - left}%` };
};

// 빈 시간을 한 시간 칸으로 나눈다. 일정에 걸린 칸은 남은 만큼만
function freeSlots(timetable, date, now) {
  return buildDay(timetable, date, now).gaps.flatMap((gap) =>
    gap.starts
      .filter((m, i) => i === 0 || m % 60 === 0)
      .map((m) => ({
        start: toTime(m),
        end: toTime(Math.min(Math.floor(m / 60) * 60 + 60, Math.floor(gap.end / 30) * 30)),
      })),
  );
}

/** 강의실별 하루 시간표 */
export default function DayGrid({ rooms, timetable, classes, reservations, date, now, editing, onSlot, onClass }) {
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
            {freeSlots(timetable.filter((e) => e.classroomId === room.id), date, now).map((s) => (
              // 칸이 많아서 키보드로는 위의 직접 등록 버튼을 쓴다
              <button
                key={s.start}
                type="button"
                tabIndex={-1}
                className={`${styles.slot} ${styles.free}`}
                style={place(s)}
                aria-label={`${room.roomNumber}호 ${s.start}~${s.end} 직접 등록`}
                onClick={() => onSlot({ classroomId: room.id, ...s })}
              >
                <span>+</span>
              </button>
            ))}
            {classes
              .filter((c) => c.classroomId === room.id)
              .map((c) => (
                <button
                  key={c.start}
                  type="button"
                  className={styles.slot}
                  style={place(c)}
                  title={`${c.title} ${c.start}~${c.end}`}
                  aria-label={`${c.title} 수업 ${c.start}~${c.end} 수정`}
                  onClick={() => onClass(c)}
                >
                  <div className={`${styles.block} ${styles.CLASS} ${isSame(c, editing) ? styles.editing : ''}`}>
                    {c.title}
                  </div>
                </button>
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

const isSame = (a, b) => b && a.scheduleId === b.scheduleId && a.exceptionId === b.exceptionId;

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
