import { toMinutes, toTime } from './date.js';
import { SLOT } from './schedule.js';

// 대학 전체 종합강의시간표에서 우리 강의실 수업만 고른다
const BUILDING = '07'; // 제7호관 정보기술대학
const DEPARTMENT = '정보통신공학과';
const DAYS = '월화수목금토일';
const SEMESTERS = [
  [/1\s*학기/, 'FIRST'],
  [/2\s*학기/, 'SECOND'],
  [/여름|하계/, 'SUMMER'],
  [/겨울|동계/, 'WINTER'],
];
const COLUMNS = { department: '학과(부)', code: '학수번호', title: '교과목명', time: '시간표(시간)' };

export const dayName = (day) => DAYS[day - 1];

/** '[07-104:월(09:00~10:15)(10:30~11:45),수(…)] [07-111:…]'을 강의실과 요일별로 나눈다 */
export function parseTimes(text) {
  const result = [];
  let day = null;
  for (const [, room, body] of text.matchAll(/\[(?:([^:\](]*):)?([^\]]*)\]/g)) {
    for (const [, dayText, times] of body.matchAll(/([월화수목금토일])?((?:\(\d\d:\d\d~\d\d:\d\d\))+)/g)) {
      // 요일이 빠져 있으면 바로 앞의 요일과 같다
      if (dayText) day = DAYS.indexOf(dayText) + 1;
      if (!day) continue;
      const blocks = [];
      for (const [, start, end] of times.matchAll(/\((\d\d:\d\d)~(\d\d:\d\d)\)/g)) {
        const last = blocks.at(-1);
        // 쉬는 시간만 있으면 이어진 수업이다
        if (last && toMinutes(start) - last.end <= SLOT) last.end = toMinutes(end);
        else blocks.push({ start: toMinutes(start), end: toMinutes(end) });
      }
      blocks.forEach((b) => result.push({ room: room?.trim() || null, day, ...b }));
    }
  }
  return result;
}

/** 엑셀 첫 시트의 줄을 받아 학기와 수업 목록을 돌려준다. 읽을 수 없으면 이유를 던진다 */
export function parseTimetable(rows) {
  const text = (value) => String(value ?? '').trim();
  const headerIndex = rows.findIndex((row) => row.some((c) => text(c) === COLUMNS.time));
  const header = headerIndex < 0 ? [] : rows[headerIndex].map(text);
  const column = Object.fromEntries(Object.entries(COLUMNS).map(([key, name]) => [key, header.indexOf(name)]));
  if (Object.values(column).some((i) => i < 0)) {
    throw new Error('종합강의시간표 파일이 아니에요. 교과목명과 시간표(시간) 열이 있는 파일을 올려 주세요.');
  }

  const heading = rows.slice(0, headerIndex).flat().map(text).join(' ');
  const year = Number(heading.match(/(\d{4})\s*학년도/)?.[1]);
  const semester = SEMESTERS.find(([pattern]) => pattern.test(heading))?.[1];
  if (!year || !semester) throw new Error('파일 첫 줄에서 학년도와 학기를 찾지 못했어요.');

  const items = [];
  rows.slice(headerIndex + 1).forEach((row, i) => {
    const ours = text(row[column.department]) === DEPARTMENT;
    parseTimes(text(row[column.time])).forEach((slot, j) => {
      const [building, number] = slot.room?.split(/-(.*)/s) ?? [];
      // 다른 건물 수업은 뺀다. 우리 학과인데 강의실이 비어 있으면 직접 고르게 한다
      if (slot.room ? building !== BUILDING : !ours) return;
      items.push({
        key: `${i}-${j}`,
        title: text(row[column.title]),
        section: text(row[column.code]).slice(-3) || null,
        ours,
        roomNumber: number ?? null,
        day: slot.day,
        start: slot.start,
        end: slot.end,
      });
    });
  });
  return { year, semester, items };
}

export const SKIP = 'skip';

// 띄어쓰기만 다르면 같은 과목이다
const titleKey = (title) => title.replace(/\s/g, '');

/**
 * 파일의 수업을 DB와 비교해 무엇을 넣고 지울지 정한다.
 * choices: 직접 고른 강의실 번호나 SKIP. existing: 그 학기에 이미 있는 수업
 */
export function planTimetable(items, { rooms, choices = {}, existing = [] }) {
  const roomIds = new Map(rooms.map((r) => [r.roomNumber, r.id]));
  const unregistered = new Set();
  const rows = [];
  for (const item of items) {
    const roomNumber = choices[item.key] ?? item.roomNumber;
    const row = { ...item, roomNumber, classroomId: roomIds.get(roomNumber), status: 'add' };
    if (roomNumber === SKIP) row.status = 'skip';
    else if (!roomNumber) Object.assign(row, { status: 'problem', reason: '강의실을 입력하세요' });
    else if (!row.classroomId) {
      if (!item.ours) {
        unregistered.add(roomNumber);
        continue;
      }
      Object.assign(row, { status: 'problem', reason: '등록되지 않은 강의실이에요' });
    }
    rows.push(row);
  }

  // 같은 강의실, 같은 요일끼리 겹치는지 본다
  const lanes = new Map();
  for (const row of rows.filter((r) => r.status === 'add')) {
    const key = `${row.classroomId}/${row.day}`;
    lanes.set(key, [...(lanes.get(key) ?? []), row]);
  }
  for (const lane of lanes.values()) {
    lane.sort((a, b) => a.start - b.start || a.end - b.end);
    lane.forEach((row, i) => {
      for (const next of lane.slice(i + 1)) {
        if (next.start >= row.end) break;
        if (next.start === row.start && next.end === row.end) {
          // 여러 과목으로 열린 합반 수업
          if (row.status === 'add') next.status = 'merged';
        } else {
          Object.assign(row, { status: 'problem', reason: `${next.title} 수업과 겹쳐요` });
          Object.assign(next, { status: 'problem', reason: `${row.title} 수업과 겹쳐요` });
        }
      }
    });
    // 10:15에 끝나면 쉬는 시간까지 10:30으로 잡는다. 바로 다음 수업은 넘지 않는다
    lane.forEach((row, i) => {
      const next = lane.slice(i + 1).find((r) => r.start >= row.end);
      row.end = Math.min(Math.ceil(row.end / SLOT) * SLOT, next?.start ?? Infinity);
    });
  }

  const used = new Set();
  for (const row of rows.filter((r) => r.status === 'add')) {
    const overlaps = existing.filter(
      (e) => e.classroomId === row.classroomId && e.day === row.day && e.start < row.end && row.start < e.end,
    );
    overlaps.forEach((e) => used.add(e.id));
    const [only] = overlaps;
    if (overlaps.length === 1 && titleKey(only.title) === titleKey(row.title) && only.start === row.start && only.end === row.end) {
      row.status = 'same';
    } else if (overlaps.length > 0) {
      row.status = 'replace';
      row.replaces = overlaps;
    }
  }

  const titles = new Set(rows.filter((r) => r.status !== 'skip').map((r) => titleKey(r.title)));
  const absent = existing
    .filter((e) => !used.has(e.id))
    // 파일에 같은 과목이 있으면 자리를 옮긴 것이다. 없으면 대학원처럼 파일에 안 나오는 수업일 수 있다
    .map((e) => ({ ...e, moved: titles.has(titleKey(e.title)) }));
  return { rows, absent, unregistered: [...unregistered].sort() };
}

/** 적용할 때 DB에 보낼 내용. removed: 지우기로 고른 기존 수업 id */
export function toChanges({ rows }, removed) {
  const added = rows.filter((r) => r.status === 'add' || r.status === 'replace');
  return {
    deleteIds: [...new Set([...added.flatMap((r) => r.replaces ?? []).map((e) => e.id), ...removed])],
    classes: added.map((r) => ({
      classroom_id: r.classroomId,
      day_of_week: r.day,
      start_time: toTime(r.start),
      end_time: toTime(r.end),
      course_name: r.title,
      section: r.section,
    })),
  };
}
