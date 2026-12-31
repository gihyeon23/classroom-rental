import { useCallback, useMemo, useRef, useState } from 'react';
import { applyTimetable, getTermClasses } from '../api/classes.js';
import { getAllClassrooms } from '../api/classrooms.js';
import { errorMessage } from '../api/supabase.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Notice from '../components/Notice.jsx';
import { toTime } from '../lib/date.js';
import { dayName, parseTimetable, planTimetable, SKIP, toChanges } from '../lib/timetableFile.js';
import common from './admin.module.css';
import styles from './UploadPage.module.css';

const SEMESTER = { FIRST: '1학기', SECOND: '2학기', SUMMER: '여름학기', WINTER: '겨울학기' };
const STATUS = {
  add: '추가',
  replace: '교체',
  same: '그대로',
  merged: '합반',
  skip: '제외',
};
const ORDER = ['problem', 'replace', 'add', 'merged', 'skip', 'same'];

async function readFile(file) {
  if (!/\.xlsx$/i.test(file.name)) {
    throw new Error('.xlsx 파일만 올릴 수 있어요. 엑셀에서 다른 이름으로 저장해 .xlsx로 바꿔 주세요.');
  }
  // 엑셀을 읽는 코드는 커서 파일을 고른 뒤에 내려받는다
  const { readSheet } = await import('read-excel-file/browser');
  let rows;
  try {
    rows = await readSheet(file);
  } catch {
    throw new Error('파일을 읽지 못했어요. 암호가 걸려 있거나 손상된 파일일 수 있어요.');
  }
  const parsed = parseTimetable(rows);
  if (parsed.items.length === 0) throw new Error('파일에 제7호관 강의실 수업이 없어요.');
  const [rooms, term] = await Promise.all([getAllClassrooms(), getTermClasses(parsed.year, parsed.semester)]);
  return { ...parsed, rooms, term };
}

export default function UploadPage() {
  const [source, setSource] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const closeNotice = useCallback(() => setNotice(''), []);
  const inputRef = useRef(null);

  const open = async (file) => {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    setSource(null);
    try {
      setSource({ ...(await readFile(file)), fileName: file.name, key: Date.now() });
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };

  return (
    <>
      <div className={common.top}>
        <h1 className={common.title}>시간표 업로드</h1>
      </div>
      <div
        className={`${styles.drop} ${dragging ? styles.dragging : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          open(e.dataTransfer.files[0]);
        }}
      >
        <p role="status">
          {busy ? '파일을 읽고 있어요' : source ? source.fileName : '종합강의시간표 엑셀을 여기에 놓으세요'}
        </p>
        <button type="button" disabled={busy} onClick={() => inputRef.current.click()}>
          {source ? '다른 파일 선택' : '파일 선택'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx"
          hidden
          onChange={(e) => {
            open(e.target.files[0]);
            e.target.value = '';
          }}
        />
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {source && (
        <Preview
          key={source.key}
          source={source}
          onCancel={() => setSource(null)}
          onApplied={(message) => {
            setSource(null);
            setNotice(message);
          }}
        />
      )}
      <Notice message={notice} onClose={closeNotice} />
    </>
  );
}

function Preview({ source, onCancel, onApplied }) {
  const { year, semester, items, rooms, term } = source;
  const [choices, setChoices] = useState({});
  const [period, setPeriod] = useState({ start: '', end: '' });
  const plan = useMemo(
    () => planTimetable(items, { rooms, choices, existing: term?.classes }),
    [items, rooms, choices, term],
  );
  const [toggled, setToggled] = useState({});
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const roomNumber = (id) => rooms.find((r) => r.id === id)?.roomNumber;
  const count = (status) => plan.rows.filter((r) => r.status === status).length;
  const problems = count('problem');
  const sorted = [...plan.rows].sort(
    (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.day - b.day || a.start - b.start,
  );
  const isRemoved = (e) => toggled[e.id] ?? e.moved;
  const { deleteIds, classes } = toChanges(plan, plan.absent.filter(isRemoved).map((e) => e.id));
  const nothing = classes.length === 0 && deleteIds.length === 0;
  const badPeriod = !term && !(period.start && period.end && period.start < period.end);

  const apply = async () => {
    setBusy(true);
    setError('');
    try {
      await applyTimetable({
        year,
        semester,
        start: term ? null : period.start,
        end: term ? null : period.end,
        deleteIds,
        classes,
      });
      onApplied(`수업 ${classes.length}개를 넣고 ${deleteIds.length}개를 지웠어요.`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <section className={styles.preview}>
      <h2>
        미리보기 <span>{`${year}학년도 ${SEMESTER[semester]}`}</span>
      </h2>
      <p className={styles.summary}>
        {problems > 0
          ? `수업 ${plan.rows.length}개 중 ${problems}개를 확인해 주세요.`
          : `수업 ${plan.rows.length}개: 추가 ${count('add')}, 교체 ${count('replace')}, 그대로 ${count('same')}.`}
        {plan.unregistered.length > 0 && ` 등록되지 않은 강의실(${plan.unregistered.join(', ')}호) 수업은 뺐어요.`}
      </p>
      {term ? (
        <p className={styles.summary}>
          학기 기간: {term.start} ~ {term.end}
        </p>
      ) : (
        <div className={styles.period}>
          <label>
            학기 시작일
            <input
              type="date"
              value={period.start}
              onChange={(e) => setPeriod((p) => ({ ...p, start: e.target.value }))}
            />
          </label>
          <label>
            학기 종료일
            <input type="date" value={period.end} onChange={(e) => setPeriod((p) => ({ ...p, end: e.target.value }))} />
          </label>
          <span>처음 올리는 학기예요. 이 기간에만 수업이 적용돼요.</span>
        </div>
      )}

      <table className={styles.table}>
        <ClassHead last="확인" />
        <tbody>
          {sorted.map((r) => (
            <tr key={r.key}>
              <td>{r.title}</td>
              <td>{dayName(r.day)}</td>
              <td>
                {toTime(r.start)}~{toTime(r.end)}
              </td>
              <td>
                {r.status === 'problem' || r.key in choices ? (
                  <select
                    aria-label={`${r.title} 강의실`}
                    value={r.classroomId || r.roomNumber === SKIP ? r.roomNumber : ''}
                    className={r.status === 'problem' ? styles.wrong : ''}
                    onChange={(e) => setChoices((c) => ({ ...c, [r.key]: e.target.value }))}
                  >
                    <option value="" disabled>
                      {r.roomNumber ? `${r.roomNumber}호` : '비어 있음'}
                    </option>
                    {rooms.map((room) => (
                      <option key={room.id} value={room.roomNumber}>
                        {room.roomNumber}호
                      </option>
                    ))}
                    <option value={SKIP}>이 수업 빼기</option>
                  </select>
                ) : (
                  `${r.roomNumber}호`
                )}
              </td>
              <td>
                <span className={`${styles.label} ${styles[r.status]}`}>{STATUS[r.status] ?? r.reason}</span>
                {r.replaces && (
                  <span className={styles.note}>
                    기존 {r.replaces.map((e) => `${e.title} ${toTime(e.start)}~${toTime(e.end)}`).join(', ')}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {plan.absent.length > 0 && (
        <>
          <h2 className={styles.absentTitle}>파일에 없는 기존 수업 {plan.absent.length}개</h2>
          <p className={styles.summary}>
            체크한 수업만 지워요. 대학원 수업처럼 파일에 나오지 않는 수업은 남겨 두세요. 지우면 그 시간을 바로 빌릴 수
            있게 돼요.
          </p>
          <table className={styles.table}>
            <ClassHead last="지우기" />
            <tbody>
              {[...plan.absent]
                .sort((a, b) => b.moved - a.moved || a.day - b.day || a.start - b.start)
                .map((e) => (
                  <tr key={e.id}>
                    <td>{e.title}</td>
                    <td>{dayName(e.day)}</td>
                    <td>
                      {toTime(e.start)}~{toTime(e.end)}
                    </td>
                    <td>{roomNumber(e.classroomId)}호</td>
                    <td>
                      <label className={styles.check}>
                        <input
                          type="checkbox"
                          checked={isRemoved(e)}
                          aria-label={`${e.title} ${dayName(e.day)} ${toTime(e.start)} 지우기`}
                          onChange={(event) => setToggled((t) => ({ ...t, [e.id]: event.target.checked }))}
                        />
                        {e.moved && <span className={styles.note}>파일에서는 다른 자리에 있어요</span>}
                      </label>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}

      <div className={styles.actions}>
        {nothing && problems === 0 && <p>바뀌는 내용이 없어요.</p>}
        {badPeriod && <p>학기 시작일과 종료일을 골라 주세요.</p>}
        <button type="button" onClick={onCancel}>
          취소
        </button>
        <button
          type="button"
          className={styles.apply}
          disabled={problems > 0 || nothing || badPeriod}
          onClick={() => {
            setError('');
            setConfirming(true);
          }}
        >
          시간표에 적용
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          title="시간표에 적용할까요?"
          confirmLabel="적용"
          busy={busy}
          error={error}
          onConfirm={apply}
          onClose={() => setConfirming(false)}
        >
          수업 {classes.length}개를 넣고 {deleteIds.length}개를 지워요.
          {deleteIds.length > 0 && ' 지운 수업의 휴강과 보강 기록도 함께 사라져요.'}
        </ConfirmDialog>
      )}
    </section>
  );
}

function ClassHead({ last }) {
  return (
    <thead>
      <tr>
        <th scope="col">과목</th>
        <th scope="col">요일</th>
        <th scope="col">시간</th>
        <th scope="col">강의실</th>
        <th scope="col">{last}</th>
      </tr>
    </thead>
  );
}
