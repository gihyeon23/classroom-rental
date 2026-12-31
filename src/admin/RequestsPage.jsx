import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { approveReservation, getRequests, HISTORY_LIMIT, rejectReservation } from '../api/admin.js';
import { errorMessage } from '../api/supabase.js';
import { getTimetable } from '../api/timetable.js';
import DayBar from '../components/DayBar.jsx';
import Legend from '../components/Legend.jsx';
import { Empty, LoadError, Loading } from '../components/LoadState.jsx';
import Notice from '../components/Notice.jsx';
import { dateParts, shortDate, toMinutes, toTime } from '../lib/date.js';
import { buildDay, KIND_LABEL } from '../lib/schedule.js';
import { useLoad } from '../lib/useLoad.js';
import { useNow } from '../lib/useNow.js';
import { useRefresh } from '../lib/useRefresh.js';
import RejectDialog from './RejectDialog.jsx';
import common from './admin.module.css';
import styles from './RequestsPage.module.css';

const TABS = [
  { status: 'PENDING', label: '승인 대기', empty: '승인을 기다리는 신청이 없어요.' },
  { status: 'APPROVED', label: '승인', empty: '승인한 신청이 없어요.' },
  { status: 'REJECTED', label: '거절', empty: '거절한 신청이 없어요.' },
];

const tableDate = (date) => {
  const { month, day, weekday } = dateParts(date);
  return `${month}/${day} (${weekday})`;
};

export default function RequestsPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.status === params.get('tab')) ?? TABS[0];

  const loadPending = useCallback(() => getRequests('PENDING'), []);
  const pending = useLoad(loadPending);
  const loadHistory = useCallback(
    async () => (tab.status === 'PENDING' ? [] : getRequests(tab.status)),
    [tab.status],
  );
  const history = useLoad(loadHistory);
  useRefresh(pending.retry);

  const { status, data, retry } = tab.status === 'PENDING' ? pending : history;
  const id = Number(params.get('id'));
  const selected = data?.find((r) => r.id === id) ?? data?.[0];
  const missing = status === 'ready' && tab.status === 'PENDING' && id > 0 && !data.some((r) => r.id === id);

  const [notice, setNotice] = useState('');
  const closeNotice = useCallback(() => setNotice(''), []);

  const show = (nextTab, nextId) =>
    setParams(
      { ...(nextTab !== 'PENDING' && { tab: nextTab }), ...(nextId && { id: nextId }) },
      { replace: true },
    );

  // 처리한 뒤에는 다음 신청을 보여준다
  const processed = (message) => {
    const index = data.indexOf(selected);
    show('PENDING', (data[index + 1] ?? data[index - 1])?.id);
    setNotice(message);
    pending.retry();
  };

  return (
    <>
      <div className={common.top}>
        <h1 className={common.title}>신청 관리</h1>
      </div>
      <div className={styles.columns}>
        <div>
          <div className={styles.tabs}>
            {TABS.map((t) => (
              <button key={t.status} type="button" aria-pressed={t === tab} onClick={() => show(t.status)}>
                {t.label}
                {t.status === 'PENDING' && pending.data ? ` ${pending.data.length}` : ''}
              </button>
            ))}
          </div>
          {missing && <p className={styles.missing}>찾던 신청은 이미 처리됐거나 시간이 지났어요.</p>}
          {status === 'loading' && <Loading />}
          {status === 'error' && <LoadError onRetry={retry} />}
          {status === 'ready' && data.length === 0 && <Empty>{tab.empty}</Empty>}
          {selected && (
            <>
              <RequestTable requests={data} selected={selected} onSelect={(r) => show(tab.status, r.id)} />
              {data.length >= HISTORY_LIMIT && tab.status !== 'PENDING' && (
                <p className={styles.limit}>최근에 처리한 {HISTORY_LIMIT}건까지 보여요.</p>
              )}
            </>
          )}
          {selected && <DaySchedule request={selected} />}
        </div>
        {selected && <RequestDetail key={selected.id} request={selected} onProcessed={processed} />}
      </div>
      <Notice message={notice} onClose={closeNotice} />
    </>
  );
}

function RequestTable({ requests, selected, onSelect }) {
  return (
    <div className={styles.tableBox}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">강의실</th>
            <th scope="col">일시</th>
            <th scope="col">신청자</th>
            <th scope="col">용도</th>
          </tr>
        </thead>
        <tbody>
          {requests.map((r) => (
            <tr key={r.id} className={r === selected ? styles.selected : ''} onClick={() => onSelect(r)}>
              <td>
                <button type="button" aria-pressed={r === selected}>
                  {r.roomNumber}호
                </button>
              </td>
              <td>
                {tableDate(r.date)} {r.start}~{r.end}
              </td>
              <td>{r.name}</td>
              <td>{r.purpose}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function useRoomDay({ classroomId, date }) {
  const now = useNow();
  const load = useCallback(() => getTimetable(date), [date]);
  const { status, data, retry } = useLoad(load);
  const events = data && buildDay(data.filter((e) => e.classroomId === classroomId), date, now).events;
  return { status, events, retry };
}

function DaySchedule({ request }) {
  const { status, events, retry } = useRoomDay(request);
  const { month, day } = dateParts(request.date);
  return (
    <section className={styles.schedule}>
      <div className={styles.scheduleHead}>
        <h2>
          {request.roomNumber}호 {month}월 {day}일 일정
        </h2>
        <Legend items={['free', 'class', 'booked', 'pending']} />
      </div>
      {status === 'loading' && <Loading />}
      {status === 'error' && <LoadError onRetry={retry} />}
      {status === 'ready' && <DayBar events={events} hours={[9, 11, 13, 15, 17, 19, 21]} large />}
    </section>
  );
}

function RequestDetail({ request: r, onProcessed }) {
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (action, message) => {
    setBusy(true);
    setError('');
    try {
      await action();
      setRejecting(false);
      onProcessed(message);
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };

  const rows = [
    ['일시', `${shortDate(r.date)} ${r.start}~${r.end}`],
    ['이름', r.name],
    ['소속', r.affiliation],
    ['연락처', r.phone || '없음'],
    ['인원', `${r.headcount}명`],
    ['용도', r.purpose],
  ];
  if (r.status === 'REJECTED') rows.push(['거절 사유', r.reason]);

  return (
    <aside className={common.panel}>
      <h2>{r.roomNumber}호 신청</h2>
      <dl className={styles.detail}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {r.status === 'PENDING' && (
        <>
          <Overlap request={r} />
          {error && !rejecting && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.buttons}>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setError('');
                setRejecting(true);
              }}
            >
              거절
            </button>
            <button
              type="button"
              className={styles.approve}
              disabled={busy}
              onClick={() => run(() => approveReservation(r.id), `${r.roomNumber}호 신청을 승인했어요.`)}
            >
              승인
            </button>
          </div>
        </>
      )}
      {rejecting && (
        <RejectDialog
          roomNumber={r.roomNumber}
          busy={busy}
          error={error}
          onClose={() => setRejecting(false)}
          onReject={(reason) => run(() => rejectReservation(r.id, reason), `${r.roomNumber}호 신청을 거절했어요.`)}
        />
      )}
    </aside>
  );
}

function Overlap({ request: r }) {
  const { status, events } = useRoomDay(r);
  if (status !== 'ready') {
    return (
      <div className={styles.overlap}>
        <strong>{status === 'loading' ? '일정을 확인하고 있어요' : '겹치는 일정을 확인하지 못했어요'}</strong>
      </div>
    );
  }
  const start = toMinutes(r.start);
  const end = toMinutes(r.end);
  const others = events.filter((e) => !(e.kind === 'PENDING' && e.start === start && e.end === end));
  const clash = others.find((e) => e.start < end && start < e.end);
  const next = others.find((e) => e.start >= end);
  return (
    <div className={styles.overlap}>
      <strong className={clash ? styles.clash : ''}>
        {clash
          ? `겹치는 일정 있음: ${toTime(clash.start)}~${toTime(clash.end)} ${KIND_LABEL[clash.kind]}`
          : '겹치는 일정 없음'}
      </strong>
      <span>{next ? `다음 일정: ${toTime(next.start)} ${KIND_LABEL[next.kind]}` : '이후 일정도 없음'}</span>
    </div>
  );
}
