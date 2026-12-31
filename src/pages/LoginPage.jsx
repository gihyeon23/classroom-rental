import { useCallback, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { signInWithKakao } from '../api/auth.js';
import { getClassroom } from '../api/classrooms.js';
import BookingSummary from '../components/BookingSummary.jsx';
import { Loading } from '../components/LoadState.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { rememberNext, safeNext, useAuth } from '../lib/auth.jsx';
import { modeOf, readBooking, timetablePath } from '../lib/booking.js';
import { useLoad } from '../lib/useLoad.js';
import page from './page.module.css';
import styles from './LoginPage.module.css';

const STEPS = ['카카오로 로그인', '이름과 사용 용도 적기', '과사 승인 후 강의실 사용'];

export default function LoginPage() {
  const { user, checking } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [path, search] = next.split('?');
  const nextParams = new URLSearchParams(search);
  const forAdmin = path.startsWith('/admin');
  const booking = path === '/request' ? readBooking(nextParams) : null;

  const roomId = booking?.room;
  const loadRoom = useCallback(async () => (roomId ? getClassroom(roomId) : null), [roomId]);
  const room = useLoad(loadRoom);

  const [moving, setMoving] = useState(false);
  const [error, setError] = useState(params.has('failed') ? '로그인하지 못했어요. 다시 시도해 주세요.' : '');

  if (checking) return <Loading />;
  if (user) return <Navigate to={next} replace />;

  const login = async () => {
    setMoving(true);
    setError('');
    try {
      rememberNext(next);
      await signInWithKakao({ chooseAccount: forAdmin });
    } catch {
      setMoving(false);
      setError('로그인하지 못했어요. 다시 시도해 주세요.');
    }
  };

  return (
    <div className={page.page}>
      <PageHeader
        title="로그인"
        back={booking ? timetablePath(booking.room, booking, modeOf(nextParams)) : '/'}
        backLabel="이전 화면으로"
      />
      <main className={page.main}>
        {booking && <BookingSummary roomNumber={room.data?.roomNumber} booking={booking} />}
        <h2 className={styles.title}>{booking ? '신청하려면 로그인해 주세요' : '로그인해 주세요'}</h2>
        <p className={styles.text}>
          {forAdmin ? '관리자로 등록된 카카오 계정으로 로그인하세요.' : '내 신청을 확인하고 수정하거나 취소할 수 있어요.'}
        </p>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <button type="button" className={styles.kakao} onClick={login} disabled={moving}>
          <svg width="18" height="17" viewBox="0 0 18 17" aria-hidden="true">
            <path
              fill="currentColor"
              d="M9 1C4.6 1 1 3.8 1 7.2c0 2.2 1.5 4.1 3.700 5.200l-.8 3.200c-.1.3.2.5.5.3l3.700-2.500c.3 0 .6.1.9.1 4.400 0 8-2.800 8-6.300S13.400 1 9 1z"
            />
          </svg>
          {moving ? '카카오로 이동 중' : '카카오로 계속하기'}
        </button>
        {!forAdmin && (
          <>
            <h3 className={styles.stepTitle}>신청 순서</h3>
            <ol className={styles.steps}>
              {STEPS.map((step, i) => (
                <li key={step}>
                  <span aria-hidden="true">{i + 1}</span>
                  {step}
                </li>
              ))}
            </ol>
          </>
        )}
      </main>
    </div>
  );
}
