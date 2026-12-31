import { toMinutes, toTime } from './date.js';
import { SLOT } from './schedule.js';

const BUILDING = '07'; // 제7호관 정보기술대학
const MAX_BREAK = 15; // 쉬는 시간이 이보다 길면 따로 있는 수업이다
const DAYS = '월화수목금토일';
const SEMESTERS = [
  [/1\s*학기/, 'FIRST'],
  [/2\s*학기/, 'SECOND'],
  [/여름|하계/, 'SUMMER'],
  [/겨울|동계/, 'WINTER'],
];
const COLUMNS = { code: '학수번호', title: '교과목명', time: '시간표(시간)' };

export const dayName = (day) => DAYS[day - 1];

// 띄어쓰기만 다르면 같은 과목이다
const titleKey = (title) => title.replace(/\s/g, '');

/** '[07-104:월(09:00~10:15)(10:30~11:45),수(…)] [07-111:…]'을 강의실과 요일별로 나눈다 */
export function parseTimes(text) {
  const result = [];
  let day = null;
  for (const [, room, body] of text.matchAll(/\[([^:\](]*):([^\]]*)\]/g)) {
    for (const [, dayText, times] of body.matchAll(/([월화수목금토일])?((?:\(\d\d:\d\d~\d\d:\d\d\))+)/g)) {
      // 요일이 빠져 있으면 바로 앞의 요일과 같다
      if (dayText) day = DAYS.indexOf(dayText) + 1;
      if (!day) continue;
      const blocks = [];
      for (const [, start, end] of times.matchAll(/\((\d\d:\d\d)~(\d\d:\d\d)\)/g)) {
        const last = blocks.at(-1);
        if (last && toMinutes(start) - last.end <= MAX_BREAK) last.end = toMinutes(end);
        else blocks.push({ start: toMinutes(start), end: toMinutes(end) });
      }
      blocks.forEach((b) => result.push({ room: room.trim(), day, ...b }));
    }
  }
  return result;
}

/**
 * 학교 전체 종합강의시간표. 1행은 제목, 2행은 열 이름, 3행부터 수업이다.
 * 7호관 수업만 돌려준다. emptyCount는 시간표가 빈 수업, unreadable은 시간표를 읽지 못한 수업
 */
export function parseTimetable(rows) {
  const text = (value) => String(value ?? '').trim();
  const [titleRow = [], headerRow = [], ...body] = rows;
  const header = headerRow.map(text);
  const column = Object.fromEntries(Object.entries(COLUMNS).map(([key, name]) => [key, header.indexOf(name)]));
  const missing = Object.keys(COLUMNS).filter((key) => column[key] < 0);
  if (missing.length > 0) {
    throw new Error(`종합강의시간표 파일이 아니에요. 2행에 ${missing.map((k) => COLUMNS[k]).join(', ')} 열이 없어요.`);
  }
  const heading = titleRow.map(text).join(' ');
  const year = Number(heading.match(/(\d{4})\s*학년도/)?.[1]);
  const semester = SEMESTERS.find(([pattern]) => pattern.test(heading))?.[1];
  if (!year || !semester) throw new Error('파일 1행에서 학년도와 학기를 찾지 못했어요.');

  const items = [];
  const unreadable = [];
  let emptyCount = 0;
  body.forEach((row, i) => {
    const title = text(row[column.title]);
    const time = text(row[column.time]);
    if (!title) return;
    if (!time) {
      emptyCount += 1;
      return;
    }
    const slots = parseTimes(time);
    if (slots.length === 0) unreadable.push(title);
    slots.forEach((slot, j) => {
      const [building, roomNumber] = slot.room.split(/-(.*)/s);
      if (building !== BUILDING) return;
      const section = text(row[column.code]).slice(-3) || null;
      items.push({ key: `${i}-${j}`, title, section, roomNumber, day: slot.day, start: slot.start, end: slot.end });
    });
  });
  return { year, semester, items, emptyCount, unreadable };
}

/**
 * 파일의 수업을 DB와 비교한다. existing은 그 학기에 이미 있는 수업이다.
 * 업로드한 수업만 바꾸고, 직접 넣은 수업(manual)과 겹치면 problem이 된다
 */
export function planTimetable(items, { rooms, existing = [] }) {
  const roomIds = new Map(rooms.map((r) => [r.roomNumber, r.id]));
  const rows = items
    .filter((item) => roomIds.has(item.roomNumber))
    .map((item) => ({ ...item, classroomId: roomIds.get(item.roomNumber), status: 'add' }));

  const lanes = new Map();
  for (const row of rows) {
    const key = `${row.classroomId}/${row.day}`;
    lanes.set(key, [...(lanes.get(key) ?? []), row]);
  }
  for (const lane of lanes.values()) {
    lane.sort((a, b) => a.start - b.start || a.end - b.end);
    lane.forEach((row, i) => {
      for (const next of lane.slice(i + 1)) {
        if (next.start >= row.end) break;
        if (next.start === row.start && next.end === row.end) {
          // 여러 과목으로 열린 합반 수업은 한 번만 넣는다
          if (row.status === 'add') next.status = 'merged';
        } else {
          Object.assign(row, { status: 'problem', reason: `파일의 ${next.title} 수업과 겹쳐요` });
          Object.assign(next, { status: 'problem', reason: `파일의 ${row.title} 수업과 겹쳐요` });
        }
      }
    });
    // 10:15에 끝나면 10:30으로 올린다. 18:55처럼 그 사이에 시작하는 다음 수업이 있으면 거기까지만
    lane.forEach((row, i) => {
      const next = lane.slice(i + 1).find((r) => r.start >= row.end);
      row.end = Math.min(Math.ceil(row.end / SLOT) * SLOT, next?.start ?? Infinity);
    });
  }

  const manual = existing.filter((e) => e.manual);
  const uploaded = existing.filter((e) => !e.manual);
  const kept = new Set();
  for (const row of rows.filter((r) => r.status === 'add')) {
    const sameLane = (e) => e.classroomId === row.classroomId && e.day === row.day;
    const clash = manual.find((e) => sameLane(e) && e.start < row.end && row.start < e.end);
    const same = uploaded.find(
      (e) => sameLane(e) && e.start === row.start && e.end === row.end && titleKey(e.title) === titleKey(row.title),
    );
    if (clash) {
      row.status = 'problem';
      row.reason = `직접 넣은 ${clash.title}(${toTime(clash.start)}~${toTime(clash.end)})과 겹쳐요`;
    } else if (same) {
      row.status = 'same';
      kept.add(same.id);
    }
  }
  return { rows, manual, removed: uploaded.filter((e) => !kept.has(e.id)) };
}

/** DB에 보낼 수업 전체. 이미 있는 수업도 함께 보내야 지워지지 않는다 */
export const toClasses = ({ rows }) =>
  rows
    .filter((r) => r.status === 'add' || r.status === 'same')
    .map((r) => ({
      classroom_id: r.classroomId,
      day_of_week: r.day,
      start_time: toTime(r.start),
      end_time: toTime(r.end),
      course_name: r.title,
      section: r.section,
    }));
