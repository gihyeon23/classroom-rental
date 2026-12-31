import { useState } from 'react';
import { cancelClass, moveClassOnce, moveClassWeekly } from '../api/classes.js';
import { errorMessage } from '../api/supabase.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { formatDate, shortDate } from '../lib/date.js';
import { formStyles as styles, PanelHead, PlaceFields } from './form.jsx';

/** A5 일정 수정. date는 지금 보고 있는 수업 날짜 */
export default function ClassPanel({ rooms, item, date, onDone, onFailed, onClose }) {
  const original = { classroomId: item.classroomId, date, start: item.start, end: item.end };
  const [to, setTo] = useState(original);
  const [weekly, setWeekly] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const oneDay = Boolean(item.exceptionId);

  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      onDone(await action(), true);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
      onFailed();
    }
  };

  const save = (event) => {
    event.preventDefault();
    if (Object.keys(original).every((key) => original[key] === to[key])) {
      setError('바뀐 내용이 없어요.');
      return;
    }
    run(async () => {
      if (weekly) return `${await moveClassWeekly(item, date, to)}주 수업을 변경했어요.`;
      await moveClassOnce(item, date, to);
      return '수업을 변경했어요.';
    });
  };

  const when = oneDay ? shortDate(date) : `매주 ${formatDate(date).split(' ').at(-1)}`;
  return (
    <form onSubmit={save} noValidate>
      <PanelHead title="일정 수정" text={`${item.title} 수업, ${when} ${item.start}~${item.end}`} onClose={onClose} />
      <PlaceFields
        rooms={rooms}
        value={to}
        onChange={(patch) => {
          setTo((prev) => ({ ...prev, ...patch }));
          setError('');
        }}
      />
      {!oneDay && (
        <fieldset className={styles.scope}>
          <legend>적용 범위</legend>
          <label className={styles.check}>
            <input type="radio" name="scope" checked={!weekly} onChange={() => setWeekly(false)} />이 날만
          </label>
          <label className={styles.check}>
            <input type="radio" name="scope" checked={weekly} onChange={() => setWeekly(true)} />이 날부터 매주
          </label>
        </fieldset>
      )}
      {error && !confirming && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={styles.submit} disabled={busy}>
        {busy && !confirming ? '저장하는 중' : '변경 저장'}
      </button>
      <button
        type="button"
        className={styles.secondary}
        disabled={busy}
        onClick={() => {
          setError('');
          setConfirming(true);
        }}
      >
        이 날 휴강 처리
      </button>
      {confirming && (
        <ConfirmDialog
          title="휴강 처리할까요?"
          confirmLabel="휴강 처리"
          busy={busy}
          error={error}
          onClose={() => setConfirming(false)}
          onConfirm={() =>
            run(async () => {
              await cancelClass(item, date);
              return '휴강 처리했어요.';
            })
          }
        >
          {shortDate(date)} {item.start}~{item.end} {item.title}. 이 시간은 바로 대여할 수 있게 돼요.
        </ConfirmDialog>
      )}
    </form>
  );
}
