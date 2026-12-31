import { useCallback } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { getActiveReservations } from '../api/admin.js';
import { getAllClassrooms } from '../api/classrooms.js';
import { getTimetable } from '../api/timetable.js';
import Legend from '../components/Legend.jsx';
import { Empty, LoadError, Loading } from '../components/LoadState.jsx';
import StatusLabel from '../components/StatusLabel.jsx';
import { addDays, dateParts, formatDate, isDate } from '../lib/date.js';
import { useLoad } from '../lib/useLoad.js';
import { useNow } from '../lib/useNow.js';
import { useRefresh } from '../lib/useRefresh.js';
import DateNav from './DateNav.jsx';
import DayGrid from './DayGrid.jsx';
import common from './admin.module.css';
import styles from './DayPage.module.css';

export default function DayPage() {
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const date = isDate(params.get('date')) ? params.get('date') : now.date;
  const load = useCallback(async () => {
    const [rooms, timetable, reservations] = await Promise.all([
      getAllClassrooms(),
      getTimetable(date),
      getActiveReservations(date, date),
    ]);
    return { rooms, classes: timetable.filter((e) => e.kind === 'CLASS'), reservations };
  }, [date]);
  const { status, data, retry } = useLoad(load);
  useRefresh(retry);

  const { month, day } = dateParts(date);
  const go = (target) => setParams({ date: target }, { replace: true });

  return (
    <>
      <div className={common.top}>
        <h1 className={common.title}>
          <Link to={`/admin?month=${date.slice(0, 7)}`} className={styles.back} aria-label={`${month}월 달력으로`}>
            <ArrowLeft size={20} strokeWidth={2.25} />
          </Link>
          {month}월 달력
        </h1>
      </div>
      <div className={styles.columns}>
        <section className={styles.schedule}>
          <div className={styles.bar}>
            <DateNav
              mark={day}
              title={formatDate(date)}
              sub="강의실별 일정"
              unit="날"
              onMove={(step) => go(addDays(date, step))}
              onToday={() => go(now.date)}
            />
            <Legend items={['class', 'booked', 'pending']} />
          </div>
          {status === 'loading' && <Loading />}
          {status === 'error' && <LoadError onRetry={retry} />}
          {status === 'ready' && data.rooms.length === 0 && <Empty>등록된 강의실이 없어요.</Empty>}
          {status === 'ready' && data.rooms.length > 0 && <DayGrid {...data} />}
        </section>
        <aside className={common.panel}>
          <DayReservations reservations={data?.reservations} />
        </aside>
      </div>
    </>
  );
}

function DayReservations({ reservations }) {
  return (
    <>
      <h2>이 날의 예약{reservations ? ` ${reservations.length}건` : ''}</h2>
      {reservations?.length === 0 && <p className={styles.none}>이 날은 예약이 없어요.</p>}
      <ul className={styles.list}>
        {reservations?.map((r) => {
          const content = (
            <>
              <p className={styles.cardHead}>
                <strong>
                  {r.roomNumber}호&nbsp; {r.start}~{r.end}
                </strong>
                <StatusLabel status={r.status} />
              </p>
              <p className={styles.cardText}>
                {r.name}, {r.purpose}
              </p>
            </>
          );
          return (
            <li key={r.id}>
              {r.status === 'PENDING' ? (
                <Link to={`/admin/requests?id=${r.id}`} className={styles.card}>
                  {content}
                </Link>
              ) : (
                <div className={styles.card}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
