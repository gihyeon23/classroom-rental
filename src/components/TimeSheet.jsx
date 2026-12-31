import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { toTime } from '../lib/date.js';
import { changeStart, endOptions, KIND_LABEL } from '../lib/schedule.js';
import styles from './TimeSheet.module.css';

export default function TimeSheet({ gap, selection, submitLabel, onChange, onClose, onSubmit }) {
  const sheetRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    sheetRef.current.focus({ preventScroll: true });
    return () => opener?.focus?.({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const limit = gap.next ? `${toTime(gap.end)} ${KIND_LABEL[gap.next.kind]} 전까지` : `${toTime(gap.end)}까지`;

  return (
    <section className={styles.sheet} role="dialog" aria-labelledby="time-sheet-title" tabIndex={-1} ref={sheetRef}>
      <div className={styles.head}>
        <h2 id="time-sheet-title">시간 선택</h2>
        <button type="button" className={styles.close} aria-label="닫기" onClick={onClose}>
          <X size={18} />
        </button>
      </div>
      <TimeOptions
        title="시작"
        options={gap.starts}
        value={selection.start}
        onPick={(start) => onChange(changeStart(gap, selection, start))}
      />
      <TimeOptions
        title="종료"
        hint={limit}
        options={endOptions(gap, selection.start)}
        value={selection.end}
        onPick={(end) => onChange({ ...selection, end })}
      />
      <button type="button" className={styles.submit} onClick={onSubmit}>
        {toTime(selection.start)}~{toTime(selection.end)} {submitLabel}
      </button>
    </section>
  );
}

function TimeOptions({ title, hint, options, value, onPick }) {
  const rowRef = useRef(null);
  const first = options[0];

  // 고른 시각이 보이게 줄만 옆으로 옮긴다. 이미 보이면 그대로 둔다
  useEffect(() => {
    const row = rowRef.current;
    const button = row.querySelector('[aria-pressed="true"]');
    if (!button) return;
    const left = button.offsetLeft - row.offsetLeft;
    const hidden = left < row.scrollLeft + 20 || left + button.offsetWidth > row.scrollLeft + row.clientWidth - 20;
    if (hidden) row.scrollLeft = left - 20 - button.offsetWidth - 8;
  }, [value, first]);

  return (
    <div className={styles.group} role="group" aria-label={title}>
      <p className={styles.label}>
        <strong>{title}</strong>
        {hint && <span>{hint}</span>}
      </p>
      <div className={styles.row} ref={rowRef}>
        {options.map((m) => (
          <button key={m} type="button" aria-pressed={m === value} onClick={() => onPick(m)}>
            {toTime(m)}
          </button>
        ))}
      </div>
    </div>
  );
}
