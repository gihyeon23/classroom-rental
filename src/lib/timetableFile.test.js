import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTimes, parseTimetable, planTimetable, toClasses } from './timetableFile.js';

const TITLE = ['2027학년도 1학기 종합강의시간표(기준일자: 2027. 2. 1.)'];
const HEADER = ['순번', '학과(부)', '학수번호', '교과목명', '시간표(시간)'];
const file = (...rows) => [TITLE, HEADER, ...rows];
const row = (title, time, department = '컴퓨터공학부') => [1, department, 'ABC001', title, time];
const rooms = [
  { id: 1, roomNumber: '104' },
  { id: 2, roomNumber: '205' },
];
const m = (h, min = 0) => h * 60 + min;
const plan = (rows, existing) => planTimetable(parseTimetable(file(...rows)).items, { rooms, existing });
const old = (id, title, day, start, end, manual = false) => ({ id, classroomId: 1, day, start, end, title, manual });

test('강의실과 요일을 나누고 15분 이하로 쉬는 교시는 합친다', () => {
  assert.deepEqual(parseTimes(' [07-104:월(09:00~10:15)(10:30~11:45),수(09:00~09:50)(10:06~10:50)] [07-205:화(13:00~13:50)]'), [
    { room: '07-104', day: 1, start: m(9), end: m(11, 45) },
    { room: '07-104', day: 3, start: m(9), end: m(9, 50) },
    { room: '07-104', day: 3, start: m(10, 6), end: m(10, 50) },
    { room: '07-205', day: 2, start: m(13), end: m(13, 50) },
  ]);
});

test('열은 이름으로 찾고, 학과와 상관없이 등록된 7호관 강의실만 고른다', () => {
  const rows = [TITLE, ['시간표(시간)', '교과목명', '학수번호'],
    ['[07-104:월(09:00~10:15)]', 'A', 'X001'],
    ['[15-104:월(09:00~10:15)]', 'B', 'X002'],
    ['[07-999:월(09:00~10:15)]', 'C', 'X003'],
    [null, 'D', 'X004'],
    [null, null, null],
  ];
  const parsed = parseTimetable(rows);
  assert.deepEqual([parsed.year, parsed.semester, parsed.emptyCount], [2027, 'FIRST', 1]);
  assert.deepEqual(planTimetable(parsed.items, { rooms }).rows.map((r) => r.title), ['A']);
  assert.throws(() => parseTimetable([TITLE, ['이름'], ['값']]), /시간표\(시간\)/);
});

test('끝나는 시각은 30분 단위로 올리되 다음 수업을 넘지 않는다', () => {
  const { rows } = plan([row('A', '[07-104:월(09:00~10:15)]'), row('B', '[07-104:화(18:00~18:50)]'), row('C', '[07-104:화(18:55~19:45)]')]);
  assert.deepEqual(rows.map((r) => [r.start, r.end]), [[m(9), m(10, 30)], [m(18), m(18, 55)], [m(18, 55), m(20)]]);
});

test('파일 안에서 겹치면 막고, 합반은 한 번만 넣는다', () => {
  const clash = plan([row('A', '[07-104:월(09:00~10:15)]'), row('B', '[07-104:월(09:30~10:45)]')]);
  assert.deepEqual(clash.rows.map((r) => r.status), ['problem', 'problem']);
  const merged = plan([row('A', '[07-104:월(09:00~10:15)]'), row('B', '[07-104:월(09:00~10:15)]')]);
  assert.deepEqual(merged.rows.map((r) => r.status), ['add', 'merged']);
  assert.equal(toClasses(merged).length, 1);
});

test('업로드한 수업만 바꾸고 직접 넣은 수업은 남긴다', () => {
  const result = plan(
    [row('글쓰기이론', '[07-104:월(09:00~10:15)]'), row('B', '[07-104:화(09:00~10:15)]')],
    [old(1, '글쓰기 이론', 1, m(9), m(10, 30)), old(2, 'X', 2, m(10), m(12)), old(3, '대학원 수업', 5, m(9), m(12), true)],
  );
  assert.deepEqual(result.rows.map((r) => r.status), ['same', 'add']);
  assert.deepEqual(result.removed.map((e) => e.id), [2]);
  assert.deepEqual(result.manual.map((e) => e.id), [3]);
  assert.equal(toClasses(result).length, 2);
});

test('직접 넣은 수업과 겹치면 막는다. 올림한 시간도 본다', () => {
  const manual = [old(1, '대학원 수업', 1, m(10, 15), m(12), true)];
  const [clash] = plan([row('A', '[07-104:월(09:00~10:15)]')], manual).rows;
  assert.equal(clash.status, 'problem');
  assert.match(clash.reason, /대학원 수업\(10:15~12:00\)과/);
});
