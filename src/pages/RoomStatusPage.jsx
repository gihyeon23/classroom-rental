import { useCallback, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { getRentableClassrooms } from '../api/classrooms.js';
import { getTimetable } from '../api/timetable.js';
import DateMark from '../components/DateMark.jsx';
import { Empty, LoadError, Loading } from '../components/LoadState.jsx';
import Notice from '../components/Notice.jsx';
import RoomCard from '../components/RoomCard.jsx';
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
  const [notice, setNotice] = useState('');
  const closeNotice = useCallback(() => setNotice(''), []);

  const load = useCallback(() => Promise.all([getRentableClassrooms(), getTimetable(date)]), [date]);
  const { status, data, retry } = useLoad(load);

  const move = (step) => {
    const target = nextWeekday(date, step);
    return {
      disabled: !isBookable(target, now.date),
      onClick: () => setParams({ date: target }, { replace: true }),
    };
  };

  return (
    <div className={page.page}>
      <header className={page.header}>
        <h1 className={page.title}>강의실 대여</h1>
        {/* U5를 만들면 내 신청 화면으로 연결한다 */}
        <button type="button" className={styles.mine} onClick={() => setNotice('내 신청은 준비 중이에요.')}>
          내 신청
        </button>
      </header>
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
        {status === 'ready' && <RoomList rooms={data[0]} timetable={data[1]} date={date} now={now} />}
      </main>
      <Notice message={notice} onClose={closeNotice} />
    </div>
  );
}

function RoomList({ rooms, timetable, date, now }) {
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
          />
        </li>
      ))}
    </ul>
  );
}
