import { X } from 'lucide-react';
import { shortDate, toMinutes, toTime } from '../lib/date.js';
import { CLOSE, OPEN, SLOT } from '../lib/schedule.js';
import styles from './form.module.css';

export { styles as formStyles };

export function PanelHead({ title, text, onClose }) {
  return (
    <>
      <div className={styles.head}>
        <h2>{title}</h2>
        <button type="button" aria-label="닫기" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <p className={styles.text}>{text}</p>
    </>
  );
}

export function Field({ label, children }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function PlaceFields({ rooms, value, onChange }) {
  const { classroomId, date, start, end } = value;
  const changeStart = (next) => {
    const from = toMinutes(next);
    const until = toMinutes(end) > from ? end : toTime(Math.min(from + 60, CLOSE));
    onChange({ start: next, end: until });
  };
  return (
    <>
      <Field label="강의실">
        <select value={classroomId} onChange={(e) => onChange({ classroomId: Number(e.target.value) })}>
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.roomNumber}호{r.rentable ? '' : ' (대여 불가)'}
            </option>
          ))}
        </select>
      </Field>
      <Field label={`날짜 ${shortDate(date).match(/\(.\)/)[0]}`}>
        <input type="date" required value={date} onChange={(e) => e.target.value && onChange({ date: e.target.value })} />
      </Field>
      <div className={styles.pair}>
        <Field label="시작">
          <TimeSelect value={start} from={OPEN} to={CLOSE - SLOT} onChange={changeStart} />
        </Field>
        <Field label="종료">
          <TimeSelect value={end} from={toMinutes(start) + 1} to={CLOSE} onChange={(next) => onChange({ end: next })} />
        </Field>
      </div>
    </>
  );
}

// 19:50처럼 30분에 맞지 않는 수업 시각은 지금 값만 따로 넣는다
function TimeSelect({ value, from, to, onChange }) {
  const times = new Set([value]);
  for (let m = Math.ceil(from / SLOT) * SLOT; m <= to; m += SLOT) times.add(toTime(m));
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {[...times].sort().map((t) => (
        <option key={t}>{t}</option>
      ))}
    </select>
  );
}
