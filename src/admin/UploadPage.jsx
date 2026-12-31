import { useCallback, useRef, useState } from 'react';
import { applyTimetable, getTermClasses } from '../api/classes.js';
import { getAllClassrooms } from '../api/classrooms.js';
import { errorMessage } from '../api/supabase.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Notice from '../components/Notice.jsx';
import { toTime } from '../lib/date.js';
import { dayName, parseTimetable, planTimetable, toClasses } from '../lib/timetableFile.js';
import common from './admin.module.css';
import styles from './UploadPage.module.css';

const SEMESTER = { FIRST: '1학기', SECOND: '2학기', SUMMER: '여름학기', WINTER: '겨울학기' };
const STATUS = { add: '추가', same: '그대로', merged: '합반' };
const ORDER = ['problem', 'add', 'merged', 'same'];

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
  const [rooms, term] = await Promise.all([getAllClassrooms(), getTermClasses(parsed.year, parsed.semester)]);
  const plan = planTimetable(parsed.items, { rooms, existing: term?.classes });
  if (plan.rows.length === 0) throw new Error('파일에 등록된 7호관 강의실 수업이 없어요.');
  return { ...parsed, rooms, term, plan };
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
  const { year, semester, rooms, term, plan, emptyCount, unreadable } = source;
  const [period, setPeriod] = useState({ start: '', end: '' });
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const count = (status) => plan.rows.filter((r) => r.status === status).length;
  const problems = count('problem');
  const added = count('add');
  const usedRooms = new Set(plan.rows.map((r) => r.classroomId)).size;
  const rows = [...plan.rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || byTime(a, b));
  const nothing = added === 0 && plan.removed.length === 0;
  const badPeriod = !term && !(period.start && period.end && period.start < period.end);

  const apply = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await applyTimetable({
        year,
        semester,
        start: term ? null : period.start,
        end: term ? null : period.end,
        classes: toClasses(plan),
      });
      onApplied(`수업 ${result.inserted}개를 넣고 ${result.deleted}개를 지웠어요. 이 학기 수업은 모두 ${result.total}개예요.`);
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
          ? `수업 ${plan.rows.length}개 중 ${problems}개를 확인해 주세요. 겹치는 수업이 있으면 적용할 수 없어요.`
          : `강의실 ${usedRooms}곳, 수업 ${plan.rows.length}개: 추가 ${added}, 그대로 ${count('same')}${count('merged') ? `, 합반 ${count('merged')}` : ''}`}
      </p>
      <p className={styles.summary}>시간표가 비어 있는 {emptyCount}줄은 건너뛰었어요.</p>
      {unreadable.length > 0 && (
        <p className={styles.warning}>
          시간표를 읽지 못한 수업 {unreadable.length}개가 빠졌어요: {unreadable.slice(0, 5).join(', ')}
          {unreadable.length > 5 && ' 등'}
        </p>
      )}
      <p className={styles.summary}>
        {plan.manual.length > 0
          ? `직접 넣은 수업 ${plan.manual.length}개(대학원 수업 등)는 바꾸지 않아요.`
          : '이 학기에는 직접 넣은 수업이 없어요. 대학원 수업은 이 파일에 없으니 따로 넣어야 해요.'}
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

      <ClassTable
        rows={rows.map((r) => ({
          ...r,
          result: <span className={`${styles.label} ${styles[r.status]}`}>{STATUS[r.status] ?? r.reason}</span>,
        }))}
      />

      {plan.removed.length > 0 && (
        <>
          <h2 className={styles.removedTitle}>지워지는 수업 {plan.removed.length}개</h2>
          <p className={styles.summary}>전에 업로드했지만 이번 파일에는 없는 수업이에요. 휴강과 보강 기록도 함께 사라져요.</p>
          <ClassTable
                rows={[...plan.removed].sort(byTime).map((e) => ({
              ...e,
              key: e.id,
              roomNumber: rooms.find((r) => r.id === e.classroomId)?.roomNumber,
              result: <span className={styles.label}>삭제</span>,
            }))}
          />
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
          업로드한 수업 {added}개를 넣고 {plan.removed.length}개를 지워요. 직접 넣은 수업은 바뀌지 않아요.
        </ConfirmDialog>
      )}
    </section>
  );
}

const byTime = (a, b) => a.day - b.day || a.start - b.start;

function ClassTable({ rows }) {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th scope="col">과목</th>
          <th scope="col">요일</th>
          <th scope="col">시간</th>
          <th scope="col">강의실</th>
          <th scope="col">확인</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <td>{r.title}</td>
            <td>{dayName(r.day)}</td>
            <td>
              {toTime(r.start)}~{toTime(r.end)}
            </td>
            <td>{r.roomNumber}호</td>
            <td>{r.result}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
