import { useCallback, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { getClassroom } from '../api/classrooms.js';
import { createReservation, getMyProfile, getMyReservation, updateMyReservation } from '../api/reservations.js';
import { errorMessage } from '../api/supabase.js';
import BookingSummary from '../components/BookingSummary.jsx';
import { Empty, LoadError, Loading } from '../components/LoadState.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { useAuth } from '../lib/auth.jsx';
import { modeOf, readBooking, timetablePath } from '../lib/booking.js';
import { isBookable, toMinutes } from '../lib/date.js';
import { useLoad } from '../lib/useLoad.js';
import { useNow } from '../lib/useNow.js';
import page from './page.module.css';
import styles from './RequestPage.module.css';

// 시간을 바꾸러 다녀와도 적던 내용이 남게 한다. 개인정보라서 브라우저에 저장하지 않고 메모리에만 둔다
let draft = null;

export default function RequestPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const booking = readBooking(params);
  const mode = modeOf(params);
  const sourceId = mode.edit ?? mode.from;
  const roomId = booking?.room;

  const load = useCallback(async () => {
    if (!roomId) return null;
    const [room, profile, source] = await Promise.all([
      getClassroom(roomId),
      getMyProfile(user.id),
      sourceId ? getMyReservation(user.id, sourceId) : null,
    ]);
    return { room, profile, source };
  }, [roomId, user.id, sourceId]);
  const { status, data, retry } = useLoad(load);

  if (!booking) return <Navigate to="/" replace />;

  const back = timetablePath(booking.room, booking, mode);
  let content;
  if (status === 'loading') content = <Loading />;
  else if (status === 'error') content = <LoadError onRetry={retry} />;
  else if (!data.room?.rentable) content = <Empty>빌릴 수 없는 강의실이에요.</Empty>;
  else if (mode.edit && data.source?.status !== 'PENDING') content = <Empty>수정할 수 없는 신청이에요.</Empty>;

  return (
    <div className={page.page}>
      <PageHeader title={mode.edit ? '신청 수정' : '대여 신청'} back={back} backLabel="시간 선택으로" />
      {content ? (
        <main className={page.main}>{content}</main>
      ) : (
        <RequestForm {...data} booking={booking} mode={mode} back={back} draftKey={`${user.id}/${sourceId ?? ''}`} />
      )}
    </div>
  );
}

function RequestForm({ room, profile, source, booking, mode, back, draftKey }) {
  const navigate = useNavigate();
  const now = useNow();
  const [form, setForm] = useState(() => {
    if (draft?.key === draftKey) return draft.form;
    const base = source ?? profile;
    return {
      name: base.name,
      affiliation: base.affiliation,
      phone: base.phone,
      headcount: source ? String(source.headcount) : '',
      purpose: source?.purpose ?? '',
      agree: false,
    };
  });
  const [checked, setChecked] = useState(false);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState('');

  const change = (patch) => {
    const next = { ...form, ...patch };
    draft = { key: draftKey, form: next };
    setForm(next);
    setFailure('');
  };
  const field = (name) => ({
    id: name,
    value: form[name],
    onChange: (event) => change({ [name]: event.target.value }),
    error: checked ? errors[name] : undefined,
  });

  const errors = validate(form, room, mode);
  const passed =
    !isBookable(booking.date, now.date) || (booking.date === now.date && toMinutes(booking.start) <= now.minutes);

  const submit = async (event) => {
    event.preventDefault();
    setChecked(true);
    const first = Object.keys(errors)[0];
    if (first) {
      document.getElementById(first).focus();
      return;
    }
    setSending(true);
    setFailure('');
    const request = {
      classroomId: room.id,
      date: booking.date,
      start: booking.start,
      end: booking.end,
      name: form.name.trim(),
      affiliation: form.affiliation.trim(),
      phone: form.phone.trim(),
      headcount: Number(form.headcount),
      purpose: form.purpose.trim(),
    };
    try {
      if (mode.edit) await updateMyReservation(source.id, request);
      else await createReservation(request, form.agree);
      draft = null;
      navigate('/my', { replace: true, state: { notice: mode.edit ? '신청을 수정했어요.' : '신청을 보냈어요.' } });
    } catch (error) {
      setSending(false);
      setFailure(errorMessage(error));
    }
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <main className={page.main}>
        <BookingSummary roomNumber={room.roomNumber} booking={booking}>
          <Link to={back} className={styles.change}>
            변경
          </Link>
        </BookingSummary>
        {passed && (
          <p className={styles.error} role="alert">
            지금은 신청할 수 없는 시간이에요. 변경을 눌러 다시 골라 주세요.
          </p>
        )}
        <Field label="이름" placeholder="이름을 입력하세요" maxLength={50} autoComplete="name" {...field('name')} />
        <Field label="소속" placeholder="학과, 학년 또는 대학원" maxLength={100} {...field('affiliation')} />
        <Field
          label="연락처"
          placeholder="010-0000-0000"
          type="tel"
          maxLength={20}
          autoComplete="tel"
          {...field('phone')}
        />
        <Field
          label="사용 인원"
          placeholder={`명 (최대 ${room.capacity}명)`}
          inputMode="numeric"
          maxLength={4}
          {...field('headcount')}
        />
        <Field label="사용 용도" placeholder="예: 캡스톤 팀 회의" as="textarea" maxLength={300} {...field('purpose')} />
        <p className={styles.help}>
          정확히 적지 않으면 승인되지 않아요. 이름, 소속, 연락처는 다음 신청 때 자동으로 채워져요.
        </p>
        {!mode.edit && (
          <>
            <label className={styles.agree}>
              <input
                id="agree"
                type="checkbox"
                checked={form.agree}
                aria-invalid={Boolean(checked && errors.agree)}
                onChange={(event) => change({ agree: event.target.checked })}
              />
              개인정보 수집과 이용에 동의합니다 (필수)
            </label>
            {checked && errors.agree && <p className={styles.error}>{errors.agree}</p>}
          </>
        )}
      </main>
      <footer className={page.footer}>
        {failure && (
          <p className={styles.failure} role="alert">
            {failure}
          </p>
        )}
        <button type="submit" className={styles.submit} disabled={sending || passed}>
          {sending ? '보내는 중' : mode.edit ? '수정 보내기' : '신청 보내기'}
        </button>
      </footer>
    </form>
  );
}

function validate(form, room, mode) {
  const errors = {};
  if (!form.name.trim()) errors.name = '이름을 적어 주세요.';
  if (!form.affiliation.trim()) errors.affiliation = '소속을 적어 주세요.';
  if (!form.phone.trim()) errors.phone = '연락처를 적어 주세요.';
  if (!/^[1-9]\d*$/.test(form.headcount.trim())) errors.headcount = '인원을 숫자로 적어 주세요.';
  else if (Number(form.headcount) > room.capacity) errors.headcount = `정원 ${room.capacity}명까지 신청할 수 있어요.`;
  if (!form.purpose.trim()) errors.purpose = '사용 용도를 적어 주세요.';
  if (!mode.edit && !form.agree) errors.agree = '개인정보 수집에 동의해 주세요.';
  return errors;
}

function Field({ label, id, error, as: Tag = 'input', ...props }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <Tag id={id} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-error` : undefined} {...props} />
      {error && (
        <p id={`${id}-error`} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
