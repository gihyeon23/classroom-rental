import { useCallback, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cancelMyReservation, getMyReservations } from '../api/reservations.js';
import { errorMessage } from '../api/supabase.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { Empty, LoadError, Loading } from '../components/LoadState.jsx';
import Notice from '../components/Notice.jsx';
import PageHeader from '../components/PageHeader.jsx';
import StatusLabel from '../components/StatusLabel.jsx';
import { signOutTo, useAuth } from '../lib/auth.jsx';
import { requestPath } from '../lib/booking.js';
import { shortDate, toMinutes } from '../lib/date.js';
import { useLoad } from '../lib/useLoad.js';
import { useNow } from '../lib/useNow.js';
import page from './page.module.css';
import styles from './MyRequestsPage.module.css';

export default function MyRequestsPage() {
  const { user } = useAuth();
  const location = useLocation();
  const now = useNow();
  const load = useCallback(() => getMyReservations(user.id), [user.id]);
  const { status, data, retry } = useLoad(load);
  const [notice, setNotice] = useState(location.state?.notice ?? '');
  const closeNotice = useCallback(() => {
    setNotice('');
    // 새로고침했을 때 안내가 다시 뜨지 않게 한다
    window.history.replaceState({ ...window.history.state, usr: null }, '');
  }, []);
  const [target, setTarget] = useState(null);

  return (
    <div className={page.page}>
      <PageHeader title="내 신청" back="/" backLabel="강의실 현황으로" />
      <main className={`${page.main} ${styles.main}`}>
        <p className={styles.guide}>
          결과는 여기에만 표시돼요. 사용 전에 꼭 확인해 주세요. 승인 전에는 수정, 승인 후에는 취소만 할 수 있어요.
        </p>
        {status === 'loading' && <Loading />}
        {status === 'error' && <LoadError onRetry={retry} />}
        {status === 'ready' && data.length === 0 && <Empty>아직 신청한 강의실이 없어요.</Empty>}
        {status === 'ready' && (
          <ul className={styles.list}>
            {data.map((r) => (
              <RequestCard key={r.id} reservation={r} now={now} onCancel={() => setTarget(r)} />
            ))}
          </ul>
        )}
        <SignOut />
      </main>
      {target && (
        <CancelDialog
          reservation={target}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTarget(null);
            setNotice('취소했어요.');
            retry();
          }}
        />
      )}
      <Notice message={notice} onClose={closeNotice} />
    </div>
  );
}

function SignOut() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const leave = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await signOutTo('/');
    } catch {
      setBusy(false);
      setFailed(true);
    }
  };
  return (
    <div className={styles.signOut}>
      {failed && <p role="alert">로그아웃하지 못했어요. 다시 시도해 주세요.</p>}
      <button type="button" onClick={leave} disabled={busy}>
        로그아웃
      </button>
    </div>
  );
}

const hasPassed = (date, time, now) => date < now.date || (date === now.date && toMinutes(time) <= now.minutes);

function RequestCard({ reservation: r, now, onCancel }) {
  // 화면을 켜 둔 사이에 시작 시간이 지나면 만료로 바꾼다
  const started = hasPassed(r.date, r.start, now);
  const status = r.status === 'PENDING' && started ? 'EXPIRED' : r.status;
  const request = (mode) => requestPath(r.classroomId, r, mode);

  return (
    <li className={styles.card}>
      <div className={styles.head}>
        <h2>{r.roomNumber}호</h2>
        <StatusLabel status={status} />
      </div>
      <p className={styles.time}>
        {shortDate(r.date)} {r.start}~{r.end}
      </p>
      <p className={styles.message}>{messageOf(status, r, now)}</p>
      {status === 'PENDING' && (
        <div className={styles.buttons}>
          <Link to={request({ edit: r.id })}>수정</Link>
          <button type="button" onClick={onCancel}>
            신청 취소
          </button>
        </div>
      )}
      {status === 'APPROVED' && !started && (
        <div className={styles.buttons}>
          <button type="button" onClick={onCancel}>
            예약 취소
          </button>
        </div>
      )}
      {status === 'REJECTED' && (
        <div className={styles.buttons}>
          <Link to={request({ from: r.id })}>고쳐서 다시 신청</Link>
        </div>
      )}
    </li>
  );
}

function messageOf(status, r, now) {
  switch (status) {
    case 'PENDING':
      return '과사에서 확인하고 있어요.';
    case 'APPROVED':
      return hasPassed(r.date, r.end, now) ? '사용이 끝난 예약이에요.' : '시간에 맞춰 과사로 오시면 강의실을 열어드려요.';
    case 'REJECTED':
      return `거절 사유: ${r.reason}`;
    case 'EXPIRED':
      return '사용 시작까지 승인되지 않아 만료됐어요.';
    default:
      return `취소 사유: ${r.reason ?? '없음'}`;
  }
}

function CancelDialog({ reservation: r, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await cancelMyReservation(r.id);
      onDone();
    } catch (e) {
      setBusy(false);
      setError(errorMessage(e));
    }
  };
  return (
    <ConfirmDialog
      title={r.status === 'APPROVED' ? '예약을 취소할까요?' : '신청을 취소할까요?'}
      confirmLabel="취소하기"
      busy={busy}
      error={error}
      onConfirm={confirm}
      onClose={onClose}
    >
      {r.roomNumber}호 {shortDate(r.date)} {r.start}~{r.end}
    </ConfirmDialog>
  );
}
