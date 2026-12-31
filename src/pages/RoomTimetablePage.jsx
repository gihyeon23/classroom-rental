import { useCallback, useEffect, useRef } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getClassroom } from '../api/classrooms.js';
import { getMyReservation } from '../api/reservations.js';
import { getTimetable } from '../api/timetable.js';
import { Empty, LoadError, Loading } from '../components/LoadState.jsx';
import ModeBanner from '../components/ModeBanner.jsx';
import PageHeader from '../components/PageHeader.jsx';
import TimeSheet from '../components/TimeSheet.jsx';
import Timetable from '../components/Timetable.jsx';
import { useAuth } from '../lib/auth.jsx';
import { modeOf, requestPath, statusPath } from '../lib/booking.js';
import { dateParts, formatDate, isBookable, resolveDate, toMinutes, toTime, weekOf } from '../lib/date.js';
import { buildDay, findGap } from '../lib/schedule.js';
import { useLoad } from '../lib/useLoad.js';
import { useNow } from '../lib/useNow.js';
import page from './page.module.css';
import styles from './RoomTimetablePage.module.css';

export default function RoomTimetablePage() {
  const { classroomId } = useParams();
  const navigate = useNavigate();
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const date = resolveDate(params.get('date'), now.date);

  const loadRoom = useCallback(() => getClassroom(classroomId), [classroomId]);
  const loadTimetable = useCallback(() => getTimetable(date), [date]);
  const room = useLoad(loadRoom);
  const timetable = useLoad(loadTimetable);

  // 수정할 때는 내 신청이 잡고 있는 시간도 다시 고를 수 있다
  const { user, checking } = useAuth();
  const mode = modeOf(params);
  const { edit, from } = mode;
  const loadMine = useCallback(async () => (edit && user ? getMyReservation(user.id, edit) : null), [edit, user]);
  const mine = useLoad(loadMine);

  // 고른 시간은 주소에 둔다. 로그인이나 신청서에서 돌아와도 남아 있다
  const select = useCallback(
    (selection) => {
      const next = { date, ...(edit && { edit }), ...(from && { from }) };
      if (selection) Object.assign(next, { start: toTime(selection.start), end: toTime(selection.end) });
      setParams(next, { replace: true });
    },
    [date, edit, from, setParams],
  );
  const cancel = useCallback(() => select(null), [select]);

  const loads = [room, timetable, mine];
  const ready = !(edit && checking) && loads.every((l) => l.status === 'ready');
  const rentable = ready && room.data?.rentable;
  const day = rentable
    ? buildDay(timetable.data.filter((e) => e.classroomId === room.data.id && !isMine(e, mine.data, date)), date, now)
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
      <PageHeader
        title={room.data ? `${room.data.roomNumber}호` : '강의실 시간표'}
        back={statusPath(date, mode)}
        backLabel="강의실 현황으로"
      >
        {room.data && <span className={styles.capacity}>{room.data.capacity}명</span>}
      </PageHeader>
      <ModeBanner mode={mode} />

      <main className={page.main}>
        <div className={styles.week}>
          {weekOf(date).map((d) => (
            <button
              key={d}
              type="button"
              aria-label={formatDate(d)}
              aria-pressed={d === date}
              disabled={!isBookable(d, now.date)}
              onClick={() => d !== date && setParams({ date: d, ...mode }, { replace: true })}
            >
              <span>{dateParts(d).weekday}</span>
              <strong>{dateParts(d).day}</strong>
            </button>
          ))}
        </div>

        {loads.some((l) => l.status === 'error') ? (
          <LoadError onRetry={() => loads.filter((l) => l.status === 'error').forEach((l) => l.retry())} />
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
        <footer className={`${page.footer} ${styles.footer}`}>
          <button type="button" disabled>
            시간을 선택하세요
          </button>
        </footer>
      )}
      {selection && (
        <TimeSheet
          gap={gap}
          selection={selection}
          submitLabel={edit ? '변경하기' : '신청하기'}
          onChange={select}
          onClose={cancel}
          onSubmit={() =>
            navigate(
              requestPath(room.data.id, { date, start: toTime(selection.start), end: toTime(selection.end) }, mode),
            )
          }
        />
      )}
    </div>
  );
}

function isMine(entry, mine, date) {
  return (
    mine?.status === 'PENDING' &&
    entry.kind === 'PENDING' &&
    entry.classroomId === mine.classroomId &&
    date === mine.date &&
    entry.start === mine.start
  );
}
