import { useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { getRentableClassrooms } from '../api/classrooms.js';
import { getTimetable } from '../api/timetable.js';
import DateMark from '../components/DateMark.jsx';
import { Empty, LoadError, Loading } from '../components/LoadState.jsx';
import ModeBanner from '../components/ModeBanner.jsx';
import RoomCard from '../components/RoomCard.jsx';
import { useAdmin } from '../lib/auth.jsx';
import { modeOf } from '../lib/booking.js';
import { dateParts, formatDate, isBookable, nextWeekday, resolveDate } from '../lib/date.js';
import { buildDay } from '../lib/schedule.js';
import { useLoad } from '../lib/useLoad.js';
import { useNow } from '../lib/useNow.js';
import page from './page.module.css';
import styles from './RoomStatusPage.module.css';

export default function RoomStatusPage() {
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const date = resolveDate(params.get('date'), now.date);
  const mode = modeOf(params);
  const admin = useAdmin().data;

  const load = useCallback(() => Promise.all([getRentableClassrooms(), getTimetable(date)]), [date]);
  const { status, data, retry } = useLoad(load);

  const move = (step) => {
    const target = nextWeekday(date, step);
    return {
      disabled: !isBookable(target, now.date),
      onClick: () => setParams({ date: target, ...mode }, { replace: true }),
    };
  };

  return (
    <div className={page.page}>
      <header className={page.header}>
        <h1 className={page.title}>강의실 대여</h1>
        <nav className={styles.links}>
          {admin && (
            <Link to="/admin" className={styles.admin}>
              관리자 화면
            </Link>
          )}
          <Link to="/my" className={styles.mine}>
            내 신청
          </Link>
        </nav>
      </header>
      <ModeBanner mode={mode} />
      <main className={page.main}>
        <div className={styles.date}>
          <DateMark day={dateParts(date).day} />
          <div aria-live="polite">
            <p className={styles.dateText}>{formatDate(date)}</p>
            <p className={styles.sub}>강의실 현황</p>
          </div>
          <div className={styles.arrows}>
            <button type="button" aria-label="이전 날" {...move(-1)}>
              <ChevronLeft size={22} strokeWidth={2.5} />
            </button>
            <button type="button" aria-label="다음 날" {...move(1)}>
              <ChevronRight size={22} strokeWidth={2.5} />
            </button>
          </div>
        </div>
        {status === 'loading' && <Loading />}
        {status === 'error' && <LoadError onRetry={retry} />}
        {status === 'ready' && <RoomList rooms={data[0]} timetable={data[1]} date={date} now={now} mode={mode} />}
      </main>
    </div>
  );
}

function RoomList({ rooms, timetable, date, now, mode }) {
  if (rooms.length === 0) return <Empty>빌릴 수 있는 강의실이 없어요.</Empty>;
  return (
    <ul className={styles.list}>
      {rooms.map((room) => (
        <li key={room.id}>
          <RoomCard
            room={room}
            day={buildDay(timetable.filter((e) => e.classroomId === room.id), date, now)}
            date={date}
            now={now}
            mode={mode}
          />
        </li>
      ))}
    </ul>
  );
}
