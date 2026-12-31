import { useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getActiveReservations, getRequests, getTerms } from '../api/admin.js';
import { LoadError, Loading } from '../components/LoadState.jsx';
import { addMonths, dateParts, formatDate, monthWeeks } from '../lib/date.js';
import { useLoad } from '../lib/useLoad.js';
import { useNow } from '../lib/useNow.js';
import { useRefresh } from '../lib/useRefresh.js';
import DateNav from './DateNav.jsx';
import common from './admin.module.css';
import styles from './CalendarPage.module.css';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const MAX_ITEMS = 4;

export default function CalendarPage() {
  const now = useNow();
  const [params, setParams] = useSearchParams();
  const thisMonth = now.date.slice(0, 7);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get('month') ?? '') ? params.get('month') : thisMonth;
  const weeks = monthWeeks(month);
  const from = weeks[0][0];
  const to = weeks.at(-1)[6];

  const load = useCallback(
    () => Promise.all([getActiveReservations(from, to), getTerms(from, to), getRequests('PENDING')]),
    [from, to],
  );
  const { status, data, retry } = useLoad(load);
  useRefresh(retry);

  const [year, number] = month.split('-').map(Number);
  const go = (target) => setParams(target === thisMonth ? {} : { month: target }, { replace: true });

  return (
    <>
      <div className={styles.head}>
        <DateNav
          mark={number}
          title={`${year}년 ${number}월`}
          sub="강의실 예약 달력"
          unit="달"
          onMove={(step) => go(addMonths(month, step))}
          onToday={() => go(thisMonth)}
        />
        <ul className={styles.legend}>
          <li className={styles.approvedKey}>승인됨</li>
          <li className={styles.pendingKey}>승인 대기</li>
        </ul>
        <Link to="/admin/requests" className={styles.pendingButton}>
          승인 대기{data ? ` ${data[2].length}건` : ''}
        </Link>
        <Link to="/admin/day?new=1" className={common.primary}>
          직접 등록
        </Link>
      </div>
      <h1 className={styles.srOnly}>강의실 예약 달력</h1>
      <div className={styles.weekdays} aria-hidden="true">
        {WEEKDAYS.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      {status === 'loading' && <Loading />}
      {status === 'error' && <LoadError onRetry={retry} />}
      {status === 'ready' && (
        <div className={styles.grid}>
          {weeks.flat().map((date) => (
            <Day
              key={date}
              date={date}
              isToday={date === now.date}
              outside={!date.startsWith(month)}
              opening={data[1].some((t) => t.start === date)}
              reservations={data[0].filter((r) => r.date === date)}
            />
          ))}
        </div>
      )}
    </>
  );
}

// 15:00 → 15, 15:30 → 15:30
const hour = (time) => (time.endsWith(':00') ? String(Number(time.slice(0, 2))) : time.replace(/^0/, ''));

function Day({ date, isToday, outside, opening, reservations }) {
  const { day, weekday } = dateParts(date);
  const shown = reservations.length > MAX_ITEMS ? reservations.slice(0, MAX_ITEMS - 1) : reservations;
  const tone = outside ? styles.outside : { 일: styles.sunday, 토: styles.saturday }[weekday] ?? '';
  const dayPath = `/admin/day?date=${date}`;

  return (
    <div className={`${styles.day} ${isToday ? styles.isToday : ''}`}>
      <Link to={dayPath} className={styles.open} aria-label={`${formatDate(date)} 시간표`} />
      <p className={`${styles.number} ${tone}`}>
        <span>{day}</span>
        {opening && <em>개강</em>}
      </p>
      {shown.map((r) => (
        <Link
          key={r.id}
          to={r.status === 'PENDING' ? `/admin/requests?id=${r.id}` : dayPath}
          className={`${styles.item} ${styles[r.status]}`}
          title={`${r.roomNumber}호 ${r.start}~${r.end} ${r.name}`}
        >
          {r.roomNumber} {hour(r.start)}~{hour(r.end)} {r.name}
        </Link>
      ))}
      {reservations.length > shown.length && (
        <p className={styles.more}>{reservations.length - shown.length}개 더</p>
      )}
    </div>
  );
}
