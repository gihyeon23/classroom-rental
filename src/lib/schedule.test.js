import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, addMonths, monthWeeks, resolveDate, seoulNow, weekOf } from './date.js';
import { buildDay, changeStart, endOptions, findGap, roomStatus, selectableRange, selectNear } from './schedule.js';

const DAY = '2027-03-10';
const at = (h, m = 0, date = DAY) => ({ date, minutes: h * 60 + m });
const e = (kind, start, end) => ({ kind, start, end });
const h = (n) => n * 60;
const entries = [e('CLASS', '13:00', '15:00'), e('APPROVED', '16:00', '17:00')];

test('지난 시간과 빈 시간을 나눈다', () => {
  const day = buildDay(entries, DAY, at(10, 28));
  assert.deepEqual(day.past, [{ start: h(9), end: h(10) + 28 }]);
  assert.deepEqual(day.gaps.map((g) => [g.start, g.end]), [[h(10) + 28, h(13)], [h(15), h(16)], [h(17), h(22)]]);
  assert.equal(day.gaps[0].starts[0], h(10.5));
});

test('정각에는 이미 시작한 시각을 고를 수 없다', () => {
  assert.equal(buildDay([], DAY, at(10, 30)).gaps[0].starts[0], h(11));
  assert.equal(buildDay([], DAY, at(21, 40)).gaps[0].starts.length, 0);
});

test('가까운 30분으로 1시간을 잡고 다음 일정을 넘지 않는다', () => {
  const [gap] = buildDay(entries, DAY, at(8)).gaps;
  assert.deepEqual(selectNear(gap, h(11) + 10), { start: h(11), end: h(12) });
  assert.deepEqual(selectNear(gap, h(11) + 20), { start: h(11.5), end: h(12.5) });
  assert.deepEqual(selectNear(gap, h(12) + 55), { start: h(12.5), end: h(13) });
});

test('30분에 맞지 않는 수업 앞뒤도 30분 단위로 고른다', () => {
  const day = buildDay([e('CLASS', '18:30', '19:50'), e('CLASS', '21:20', '22:00')], DAY, at(8));
  const gap = day.gaps[1];
  assert.deepEqual(gap.starts, [h(20), h(20.5)]);
  assert.deepEqual(endOptions(gap, h(20)), [h(20.5), h(21)]);
});

test('안내하는 빈 시간은 고를 수 있는 30분 단위 시각이다', () => {
  const day = buildDay([e('CLASS', '19:50', '21:00')], DAY, at(16, 1));
  assert.deepEqual(selectableRange(day.gaps[0]), { start: h(16.5), end: h(19.5) });
  assert.deepEqual(selectableRange(day.gaps[1]), { start: h(21), end: h(22) });
});

test('시작을 바꾸면 맞지 않는 종료만 다시 잡는다', () => {
  const [gap] = buildDay(entries, DAY, at(8)).gaps;
  const sel = { start: h(10), end: h(11) };
  assert.deepEqual(changeStart(gap, sel, h(10.5)), { start: h(10.5), end: h(11) });
  assert.deepEqual(changeStart(gap, sel, h(11)), { start: h(11), end: h(12) });
});

test('지난 시간이나 겹치는 선택은 찾지 않는다', () => {
  const day = buildDay(entries, DAY, at(10, 28));
  assert.ok(findGap(day, { start: h(11), end: h(13) }));
  assert.equal(findGap(day, { start: h(10), end: h(11) }), undefined);
  assert.equal(findGap(day, { start: h(12), end: h(14) }), undefined);
});

test('시작이 지난 승인 대기는 자리를 잡지 않는다', () => {
  const pending = [e('PENDING', '11:00', '12:00')];
  assert.equal(buildDay(pending, DAY, at(10)).events.length, 1);
  assert.equal(buildDay(pending, DAY, at(11)).events.length, 0);
});

test('강의실 상태', () => {
  const s = (list, now, date = DAY) => {
    const { label, text } = roomStatus(buildDay(list, date, now), date, now);
    return [label, text];
  };
  assert.deepEqual(s(entries, at(10)), ['사용 가능', '13:00까지 비어 있어요']);
  assert.deepEqual(s(entries, at(13)), ['수업 중', '15:00에 끝나요']);
  assert.deepEqual(s(entries, at(15)), ['사용 가능', '16:00까지 비어 있어요']);
  assert.deepEqual(s(entries, at(16, 30)), ['대여 중', '17:00에 끝나요']);
  assert.deepEqual(s([e('CLASS', '09:00', '10:30'), e('CLASS', '10:30', '12:00')], at(9)), ['수업 중', '12:00에 끝나요']);
  assert.deepEqual(s(entries, at(22)), [null, '오늘 대여 시간이 끝났어요']);
  assert.deepEqual(s([], at(12), '2027-03-11'), [null, '하루 종일 비어 있어요']);
  assert.deepEqual(s([e('CLASS', '09:00', '12:00')], at(12), '2027-03-11'), [null, '12:00부터 비어 있어요']);
});

test('날짜', () => {
  assert.deepEqual(seoulNow(new Date('2026-12-31T15:05:00Z')), { date: '2027-01-01', minutes: 5 });
  assert.equal(resolveDate(null, '2027-01-02'), '2027-01-04'); // 토요일이면 월요일
  assert.equal(resolveDate('2027-13-99', DAY), DAY);
  assert.equal(resolveDate(addDays(DAY, 31), DAY), DAY);
  assert.deepEqual(weekOf('2027-01-01'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
});

test('달력의 주', () => {
  const weeks = monthWeeks('2027-03');
  assert.equal(weeks.length, 5);
  assert.equal(weeks[0][0], '2027-02-28');
  assert.equal(weeks[4][6], '2027-04-03');
  assert.equal(monthWeeks('2027-01').length, 6);
  assert.equal(addMonths('2026-12', 1), '2027-01');
});
