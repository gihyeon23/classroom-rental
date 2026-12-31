import { useState } from 'react';
import { createByAdmin } from '../api/admin.js';
import { errorMessage } from '../api/supabase.js';
import { addDays, shortDate } from '../lib/date.js';
import { Field, formStyles as styles, PanelHead, PlaceFields } from './form.jsx';

const MAX_REPEAT_DAYS = 183;

/** A3 직접 등록. 날짜는 왼쪽 시간표와 같이 움직인다 */
export default function ManualPanel({ rooms, date, initial, onDateChange, onDone, onClose }) {
  const [form, setForm] = useState({
    classroomId: rooms[0].id,
    start: '09:00',
    end: '10:00',
    weekly: false,
    until: '',
    name: '',
    affiliation: '',
    phone: '',
    headcount: '',
    purpose: '',
    ...initial,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [skipped, setSkipped] = useState(null);

  const change = ({ date: nextDate, ...patch }) => {
    if (nextDate) onDateChange(nextDate);
    setForm((prev) => ({ ...prev, ...patch }));
    setError('');
  };
  const input = (name) => ({ value: form[name], onChange: (e) => change({ [name]: e.target.value }) });

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate(form, date);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const request = {
        ...form,
        date,
        name: form.name.trim(),
        affiliation: form.affiliation.trim(),
        phone: form.phone.trim(),
        headcount: Number(form.headcount),
        purpose: form.purpose.trim(),
      };
      const results = await createByAdmin(request, form.weekly ? form.until : null);
      const failed = results.filter((r) => !r.created);
      onDone(`예약 ${results.length - failed.length}건을 등록했어요.`, failed.length === 0);
      if (failed.length > 0) setSkipped({ failed, created: results.length - failed.length });
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };

  if (skipped) {
    return (
      <>
        <PanelHead
          title="직접 등록 결과"
          text={`${skipped.created}건을 등록했고 ${skipped.failed.length}건은 겹쳐서 건너뛰었어요.`}
          onClose={onClose}
        />
        <ul className={styles.results}>
          {skipped.failed.map((r) => (
            <li key={r.date}>
              {shortDate(r.date)}
              <span>{r.message}</span>
            </li>
          ))}
        </ul>
        <button type="button" className={styles.submit} onClick={onClose}>
          확인
        </button>
      </>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <PanelHead title="직접 등록" text="전화나 방문 신청을 바로 예약으로 넣어요." onClose={onClose} />
      <PlaceFields rooms={rooms} value={{ ...form, date }} onChange={change} />
      <label className={styles.check}>
        <input type="checkbox" checked={form.weekly} onChange={(e) => change({ weekly: e.target.checked })} />
        매주 반복 (종료일 선택)
      </label>
      {form.weekly && (
        <Field label="반복 종료일 (최대 6개월)">
          <input type="date" min={addDays(date, 7)} max={addDays(date, MAX_REPEAT_DAYS)} {...input('until')} />
        </Field>
      )}
      <div className={styles.pair}>
        <Field label="이름">
          <input placeholder="이름" maxLength={50} autoComplete="off" {...input('name')} />
        </Field>
        <Field label="소속">
          <input placeholder="소속" maxLength={100} autoComplete="off" {...input('affiliation')} />
        </Field>
      </div>
      <div className={styles.pair}>
        <Field label="연락처 (선택)">
          <input type="tel" placeholder="010-0000-0000" maxLength={20} autoComplete="off" {...input('phone')} />
        </Field>
        <Field label="인원">
          <input inputMode="numeric" placeholder="명" maxLength={4} {...input('headcount')} />
        </Field>
      </div>
      <Field label="용도">
        <input placeholder="사용 용도" maxLength={300} {...input('purpose')} />
      </Field>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <button type="submit" className={styles.submit} disabled={busy}>
        {busy ? '등록하는 중' : '예약 등록'}
      </button>
    </form>
  );
}

function validate(form, date) {
  if (form.weekly && !form.until) return '반복 종료일을 골라 주세요.';
  if (form.weekly && form.until < addDays(date, 7)) return '반복 종료일은 일주일 뒤부터 고를 수 있어요.';
  if (form.weekly && form.until > addDays(date, MAX_REPEAT_DAYS)) return '반복은 최대 6개월까지 할 수 있어요.';
  if (!form.name.trim()) return '이름을 적어 주세요.';
  if (!form.affiliation.trim()) return '소속을 적어 주세요.';
  if (!/^[1-9]\d*$/.test(form.headcount.trim())) return '인원을 숫자로 적어 주세요.';
  if (!form.purpose.trim()) return '용도를 적어 주세요.';
  return '';
}
