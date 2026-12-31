import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTimes, parseTimetable, planTimetable, SKIP, toChanges } from './timetableFile.js';

const HEADER = ['순번', '학과(부)', '학수번호', '교과목명', '시간표(시간)'];
const file = (...rows) => [['2027학년도 1학기 종합강의시간표(기준일자: 2027. 2. 1.)'], HEADER, ...rows];
const ICT = '정보통신공학과';
const rooms = [
  { id: 1, roomNumber: '104' },
  { id: 2, roomNumber: '205' },
];
const m = (h, min = 0) => h * 60 + min;
const plan = (rows, options) => planTimetable(parseTimetable(file(...rows)).items, { rooms, ...options });

test('강의실, 요일, 이어진 교시를 나눈다', () => {
  assert.deepEqual(parseTimes(' [07-104:월(09:00~10:15),수(09:00~09:50)(10:00~10:50)(15:00~15:50)] [07-205:(18:00~18:50)]'), [
    { room: '07-104', day: 1, start: m(9), end: m(10, 15) },
    { room: '07-104', day: 3, start: m(9), end: m(10, 50) },
    { room: '07-104', day: 3, start: m(15), end: m(15, 50) },
    { room: '07-205', day: 3, start: m(18), end: m(18, 50) },
  ]);
});

test('학기를 읽고 다른 건물 수업은 뺀다', () => {
  const parsed = parseTimetable(
    file([1, ICT, '0001', '자료구조', '[07-104:월(09:00~10:15)]'], [2, '국문과', '0002', '문학', '[15-104:월(09:00~10:15)]'], [3, ICT, '0003', '실습', null]),
  );
  assert.deepEqual([parsed.year, parsed.semester, parsed.items.length], [2027, 'FIRST', 1]);
  assert.throws(() => parseTimetable([['이름'], ['값']]), /종합강의시간표/);
});

test('끝나는 시각은 30분 단위로 올리되 다음 수업을 넘지 않는다', () => {
  const { rows } = plan([
    [1, ICT, '1', 'A', '[07-104:월(09:00~10:15)]'],
    [2, ICT, '2', 'B', '[07-104:화(18:00~18:50)]'],
    [3, ICT, '3', 'C', '[07-104:화(18:55~19:45)]'],
  ]);
  assert.deepEqual(rows.map((r) => [r.start, r.end]), [[m(9), m(10, 30)], [m(18), m(18, 55)], [m(18, 55), m(20)]]);
});

test('강의실이 비었거나 겹치면 확인이 필요하고, 고르면 풀린다', () => {
  const rows = [
    [1, ICT, '1', 'A', '[월(09:00~10:15)]'],
    [2, ICT, '2', 'B', '[07-104:월(09:30~10:45)]'],
    [3, '컴퓨터공학부', '3', 'C', '[07-501:월(09:00~10:15)]'],
  ];
  const first = plan(rows);
  assert.deepEqual(first.rows.map((r) => r.status), ['problem', 'add']);
  assert.deepEqual(first.unregistered, ['501']);
  assert.deepEqual(plan(rows, { choices: { '0-0': '104' } }).rows.map((r) => r.status), ['problem', 'problem']);
  assert.deepEqual(plan(rows, { choices: { '0-0': '205' } }).rows.map((r) => r.status), ['add', 'add']);
  assert.deepEqual(plan(rows, { choices: { '0-0': SKIP } }).rows.map((r) => r.status), ['skip', 'add']);
});

test('합반은 한 번만 넣는다', () => {
  const { rows } = plan([
    [1, ICT, '1', 'A', '[07-104:월(09:00~10:15)]'],
    [2, ICT, '2', 'B', '[07-104:월(09:00~10:15)]'],
  ]);
  assert.deepEqual(rows.map((r) => r.status), ['add', 'merged']);
});

test('기존 수업과 비교해 넣고 지운다', () => {
  const old = (id, classroomId, day, start, end, title) => ({ id, classroomId, day, start, end, title });
  const result = plan(
    [
      [1, ICT, '001', 'A', '[07-104:월(09:00~10:15)]'],
      [2, ICT, '001', 'B', '[07-104:화(09:00~10:15)]'],
      [3, ICT, '001', 'C', '[07-205:수(09:00~10:15)]'],
    ],
    {
      existing: [
        old(1, 1, 1, m(9), m(10, 30), ' A'),
        old(2, 1, 2, m(10), m(12), 'X'),
        old(3, 1, 5, m(9), m(10), 'C'),
        old(4, 2, 5, m(9), m(12), '대학원 수업'),
      ],
    },
  );
  assert.deepEqual(result.rows.map((r) => r.status), ['same', 'replace', 'add']);
  assert.deepEqual(result.absent.map((e) => [e.id, e.moved]), [[3, true], [4, false]]);
  const { deleteIds, classes } = toChanges(result, [3]);
  assert.deepEqual(deleteIds, [2, 3]);
  assert.deepEqual(classes.map((c) => [c.course_name, c.start_time, c.end_time]), [['B', '09:00', '10:30'], ['C', '09:00', '10:30']]);
});
