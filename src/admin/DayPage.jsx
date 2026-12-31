import { useCallback, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { getActiveReservations } from '../api/admin.js';
import { getAllClassrooms } from '../api/classrooms.js';
import { getTimetable } from '../api/timetable.js';
import Legend from '../components/Legend.jsx';
import { Empty, LoadError, Loading } from '../components/LoadState.jsx';
import Notice from '../components/Notice.jsx';
import StatusLabel from '../components/StatusLabel.jsx';
import { addDays, dateParts, formatDate, isDate } from '../lib/date.js';
import { useLoad } from '../lib/useLoad.js';
import { useNow } from '../lib/useNow.js';
import { useRefresh } from '../lib/useRefresh.js';
import ClassPanel from './ClassPanel.jsx';
import DateNav from './DateNav.jsx';
import DayGrid from './DayGrid.jsx';
import ManualPanel from './ManualPanel.jsx';
import common from './admin.module.css';
import styles from './DayPage.module.css';

export default function DayPage() {
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const date = isDate(params.get('date')) ? params.get('date') : now.date;
  const load = useCallback(async () => {
    const [timetable, reservations] = await Promise.all([
      getTimetable(date),
      getActiveReservations(date, date),
    ]);
    return { timetable, classes: timetable.filter((e) => e.kind === 'CLASS'), reservations };
  }, [date]);
  const dayLoad = useLoad(load);
  // 날짜를 바꿔도 적던 내용이 사라지지 않게 강의실은 따로 불러온다
  const roomList = useLoad(getAllClassrooms);
  const rooms = roomList.data;
  const { data } = dayLoad;
  const status = [dayLoad.status, roomList.status].find((s) => s !== 'ready') ?? 'ready';
  const retry = useCallback(() => {
    dayLoad.retry();
    if (!rooms) roomList.retry();
  }, [dayLoad.retry, roomList.retry, rooms]);
  useRefresh(retry);

  const { month, day } = dateParts(date);
  const go = (target) => setParams({ date: target }, { replace: true });

  // 오른쪽 칸: null(이 날의 예약), { slot }(직접 등록), { item, date }(일정 수정)
  const [panel, setPanel] = useState(params.has('new') ? { key: 0 } : null);
  const openManual = (slot) => setPanel({ key: Date.now(), slot });
  // 새로 불러오면 보강 번호가 바뀔 수 있어서 같은 자리의 수업을 다시 찾는다
  const editing =
    panel?.item && panel.date === date
      ? data?.classes.find((c) => c.classroomId === panel.item.classroomId && c.start === panel.item.start)
      : null;
  const manual = panel && !panel.item;

  const [notice, setNotice] = useState('');
  const closeNotice = useCallback(() => setNotice(''), []);
  const close = () => setPanel(null);
  const done = (message, finished) => {
    setNotice(message);
    if (finished) close();
    retry();
  };

  return (
    <>
      <div className={common.top}>
        <h1 className={common.title}>
          <Link to={`/admin?month=${date.slice(0, 7)}`} className={styles.back} aria-label={`${month}월 달력으로`}>
            <ArrowLeft size={20} strokeWidth={2.25} />
          </Link>
          {month}월 달력
        </h1>
        <button type="button" className={common.primary} onClick={() => openManual()}>
          직접 등록
        </button>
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
          {status === 'ready' && rooms.length === 0 && <Empty>등록된 강의실이 없어요.</Empty>}
          {status === 'ready' && rooms.length > 0 && (
            <DayGrid
              {...data}
              rooms={rooms}
              date={date}
              now={now}
              editing={editing}
              onSlot={openManual}
              onClass={(item) => setPanel({ item, date })}
            />
          )}
        </section>
        <aside className={common.panel}>
          {manual && rooms?.length > 0 ? (
            <ManualPanel
              key={panel.key}
              rooms={rooms}
              date={date}
              initial={panel.slot}
              onDateChange={go}
              onDone={done}
              onClose={close}
            />
          ) : editing && rooms ? (
            <ClassPanel
              key={`${date}/${editing.classroomId}/${editing.start}`}
              rooms={rooms}
              item={editing}
              date={date}
              onDone={done}
              onFailed={retry}
              onClose={close}
            />
          ) : (
            <DayReservations reservations={data?.reservations} />
          )}
        </aside>
      </div>
      <Notice message={notice} onClose={closeNotice} />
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
      <p className={styles.tip}>빈 칸의 +를 누르면 바로 등록해요. 수업을 누르면 휴강이나 변경을 할 수 있어요.</p>
    </>
  );
}
