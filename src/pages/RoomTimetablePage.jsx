import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { getClassroom } from '../api/classrooms.js';
import { getTimetable } from '../api/timetable.js';
import { Empty, LoadError, Loading } from '../components/LoadState.jsx';
import Notice from '../components/Notice.jsx';
import TimeSheet from '../components/TimeSheet.jsx';
import Timetable from '../components/Timetable.jsx';
import { dateParts, formatDate, isBookable, resolveDate, toMinutes, toTime, weekOf } from '../lib/date.js';
import { buildDay, findGap } from '../lib/schedule.js';
import { useLoad } from '../lib/useLoad.js';
import { useNow } from '../lib/useNow.js';
import page from './page.module.css';
import styles from './RoomTimetablePage.module.css';

export default function RoomTimetablePage() {
  const { classroomId } = useParams();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const date = resolveDate(params.get('date'), now.date);

  const loadRoom = useCallback(() => getClassroom(classroomId), [classroomId]);
  const loadTimetable = useCallback(() => getTimetable(date), [date]);
  const room = useLoad(loadRoom);
  const timetable = useLoad(loadTimetable);

  const [notice, setNotice] = useState('');
  const closeNotice = useCallback(() => setNotice(''), []);

  // 고른 시간은 주소에 둔다. 로그인이나 신청서에서 돌아와도 남아 있다
  const select = useCallback(
    (selection) => {
      const next = { date };
      if (selection) Object.assign(next, { start: toTime(selection.start), end: toTime(selection.end) });
      setParams(next, { replace: true });
    },
    [date, setParams],
  );
  const cancel = useCallback(() => select(null), [select]);

  const ready = room.status === 'ready' && timetable.status === 'ready';
  const rentable = ready && room.data?.rentable;
  const day = rentable
    ? buildDay(timetable.data.filter((e) => e.classroomId === room.data.id), date, now)
    : null;

  const wanted = params.get('date') === date && params.get('start') && params.get('end')
    ? { start: toMinutes(params.get('start')), end: toMinutes(params.get('end')) }
    : null;
  const gap = day && wanted ? findGap(day, wanted) : undefined;
  const selection = gap ? wanted : null;

  const selectedRef = useRef(null);
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selection?.start, selection?.end]);

  return (
    <div className={`${page.page} ${selection ? styles.withSheet : ''}`}>
      <header className={page.header}>
        <div className={styles.heading}>
          <Link to={`/?date=${date}`} className={styles.back} aria-label="강의실 현황으로">
            <ArrowLeft size={18} strokeWidth={2.25} />
          </Link>
          <h1 className={page.title}>{room.data ? `${room.data.roomNumber}호` : '강의실 시간표'}</h1>
        </div>
        {room.data && <span className={styles.capacity}>{room.data.capacity}명</span>}
      </header>

      <main className={page.main}>
        <div className={styles.week}>
          {weekOf(date).map((d) => (
            <button
              key={d}
              type="button"
              aria-label={formatDate(d)}
              aria-pressed={d === date}
              disabled={!isBookable(d, now.date)}
              onClick={() => d !== date && setParams({ date: d }, { replace: true })}
            >
              <span>{dateParts(d).weekday}</span>
              <strong>{dateParts(d).day}</strong>
            </button>
          ))}
        </div>

        {(room.status === 'error' || timetable.status === 'error') ? (
          <LoadError
            onRetry={() => {
              if (room.status === 'error') room.retry();
              if (timetable.status === 'error') timetable.retry();
            }}
          />
        ) : !ready ? (
          <Loading />
        ) : !room.data ? (
          <Empty>없는 강의실이에요.</Empty>
        ) : !rentable ? (
          <Empty>빌릴 수 없는 강의실이에요.</Empty>
        ) : (
          <>
            <ul className={styles.legend}>
              <li className={styles.class}>수업</li>
              <li className={styles.booked}>예약</li>
              <li className={styles.pending}>승인 대기</li>
            </ul>
            <p className={styles.guide}>
              {day.gaps.some((g) => g.starts.length > 0) ? '빈 시간을 눌러 선택하세요' : '고를 수 있는 빈 시간이 없어요'}
            </p>
            <Timetable day={day} selection={selection} selectedRef={selectedRef} onSelect={select} />
          </>
        )}
      </main>

      {rentable && !selection && (
        <footer className={styles.footer}>
          <button type="button" disabled>
            시간을 선택하세요
          </button>
        </footer>
      )}
      {selection && (
        // U3, U4를 만들면 신청하기를 로그인과 신청서로 연결한다
        <TimeSheet
          gap={gap}
          selection={selection}
          onChange={select}
          onClose={cancel}
          onSubmit={() => setNotice('신청 기능은 준비 중이에요.')}
        />
      )}
      <Notice message={notice} onClose={closeNotice} />
    </div>
  );
}
