import { toTime } from '../lib/date.js';
import { CLOSE, OPEN, selectableRange, selectNear } from '../lib/schedule.js';
import styles from './Timetable.module.css';

const HOUR_PX = 36;
const HOURS = Array.from({ length: (CLOSE - OPEN) / 60 + 1 }, (_, i) => OPEN + i * 60);
const EVENT_TITLE = { CLASS: '수업', APPROVED: '예약됨', PENDING: '승인 대기' };

const px = (minutes) => (minutes / 60) * HOUR_PX;
const place = ({ start, end }) => ({ top: px(start - OPEN), height: px(end - start) });
const label = ({ start, end }) => `${toTime(start)}~${toTime(end)}`;

/** selectedRef는 선택한 시간 칸에 붙는다. 창에 가려지지 않게 옮길 때 쓴다 */
export default function Timetable({ day, selection, selectedRef, onSelect }) {
  const pick = (gap) => (event) => {
    // 키보드로 누르면 위치가 없어서 빈 시간의 처음으로 잡는다
    const offset = event.detail === 0 ? 0 : event.clientY - event.currentTarget.getBoundingClientRect().top;
    onSelect(selectNear(gap, gap.start + (offset / HOUR_PX) * 60));
  };

  return (
    <div className={styles.grid} style={{ height: px(CLOSE - OPEN) }}>
      {HOURS.map((m) => (
        <div key={m} className={styles.hour} style={{ top: px(m - OPEN) }} aria-hidden="true">
          <span>{toTime(m)}</span>
        </div>
      ))}
      <div className={styles.lane}>
        {day.past.map((p) => (
          <div key={p.start} className={styles.slot} style={place(p)}>
            <div className={`${styles.block} ${styles.past}`}>{px(p.end - p.start) >= 27 && '지난 시간'}</div>
          </div>
        ))}
        {day.gaps
          .filter((g) => g.starts.length > 0)
          .map((g) => (
            <button
              key={g.end}
              type="button"
              className={styles.gap}
              style={place(g)}
              aria-label={`빈 시간 ${label(selectableRange(g))} 선택`}
              onClick={pick(g)}
            />
          ))}
        {day.events.map((e) => (
          <Block key={e.start} range={e} className={styles[e.kind]} title={EVENT_TITLE[e.kind]} />
        ))}
        {selection && (
          <Block range={selection} className={styles.selected} title="선택한 시간" blockRef={selectedRef} inlineTime />
        )}
      </div>
    </div>
  );
}

function Block({ range, className, title, blockRef, inlineTime = false }) {
  const height = px(range.end - range.start);
  const tall = height >= 45;
  const size = tall ? '' : height < 27 ? styles.tiny : styles.short;
  return (
    <div className={`${styles.slot} ${styles.passive}`} style={place(range)} ref={blockRef}>
      <div className={`${styles.block} ${className} ${size}`}>
        <strong>{title}</strong>
        <span className={tall || inlineTime ? undefined : styles.srOnly}>{label(range)}</span>
      </div>
    </div>
  );
}
