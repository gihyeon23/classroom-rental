import { toMinutes, toTime } from './date.js';

export const OPEN = 9 * 60;
export const CLOSE = 22 * 60;
export const SLOT = 30;
const DEFAULT_LENGTH = 60;

export const KIND_LABEL = { CLASS: '수업', APPROVED: '예약', PENDING: '승인 대기' };

const range = (from, to) => {
  const list = [];
  for (let m = from; m <= to; m += SLOT) list.push(m);
  return list;
};

/**
 * 강의실 하루 일정을 화면에 그릴 모양으로 나눈다.
 * events: 수업과 예약, past: 지난 빈 시간, gaps: 고를 수 있는 빈 시간
 */
export function buildDay(entries, date, now) {
  const isToday = date === now.date;
  const pastUntil = isToday ? Math.min(Math.max(now.minutes, OPEN), CLOSE) : date < now.date ? CLOSE : OPEN;

  const events = entries
    .map((e) => ({ kind: e.kind, start: Math.max(toMinutes(e.start), OPEN), end: Math.min(toMinutes(e.end), CLOSE) }))
    .filter((e) => e.start < e.end)
    // 시작까지 승인이 없으면 만료라서 자리를 잡지 않는다
    .filter((e) => !(e.kind === 'PENDING' && isToday && e.start <= now.minutes))
    .sort((a, b) => a.start - b.start);

  const past = [];
  const gaps = [];
  let cursor = OPEN;
  for (const next of [...events, null]) {
    const end = next ? next.start : CLOSE;
    const split = Math.min(Math.max(pastUntil, cursor), end);
    if (cursor < split) past.push({ start: cursor, end: split });
    if (split < end) {
      const first = Math.ceil(split / SLOT) * SLOT;
      const starts = range(first, end - SLOT).filter((m) => !isToday || m > now.minutes);
      gaps.push({ start: split, end, next, starts });
    }
    cursor = Math.max(cursor, next ? next.end : CLOSE);
  }
  return { events, past, gaps };
}

export function endOptions(gap, start) {
  return range(start + SLOT, Math.floor(gap.end / SLOT) * SLOT);
}

/** 빈 시간에서 실제로 고를 수 있는 처음과 끝. 16:01~19:50이면 16:30~19:30 */
export function selectableRange(gap) {
  const start = gap.starts[0];
  return { start, end: endOptions(gap, start).at(-1) };
}

const defaultEnd = (gap, start) => Math.min(start + DEFAULT_LENGTH, endOptions(gap, start).at(-1));

/** 누른 위치(분)와 가장 가까운 시작 시각으로 1시간을 잡는다 */
export function selectNear(gap, minutes) {
  const start = gap.starts.reduce((a, b) => (Math.abs(b - minutes) < Math.abs(a - minutes) ? b : a));
  return { start, end: defaultEnd(gap, start) };
}

/** 시작을 바꾼다. 종료가 맞지 않게 되면 다시 1시간 뒤로 맞춘다 */
export function changeStart(gap, selection, start) {
  return { start, end: selection.end > start ? selection.end : defaultEnd(gap, start) };
}

/** 고른 시간이 들어 있는 빈 시간. 지금은 고를 수 없는 시간이면 undefined */
export function findGap(day, selection) {
  return day.gaps.find(
    (g) => g.starts.includes(selection.start) && endOptions(g, selection.start).includes(selection.end),
  );
}

// from에 진행 중인 일정부터 쉬는 시간 없이 이어지는 일정의 끝
function busyUntil(events, from, sameKind) {
  let end = from;
  let kind = null;
  for (const e of events) {
    if (e.end <= from) continue;
    if (e.start > end || (sameKind && kind && e.kind !== kind)) break;
    kind = e.kind;
    end = e.end;
  }
  return end;
}

/** U1 카드의 라벨과 안내 문구. '지금' 라벨은 오늘 운영 시간에만 붙인다 */
export function roomStatus({ events }, date, now) {
  const isToday = date === now.date;
  if (isToday && now.minutes >= CLOSE) return { label: null, text: '오늘 대여 시간이 끝났어요' };

  const isLive = isToday && now.minutes >= OPEN;
  const from = isLive ? now.minutes : OPEN;
  const current = events.find((e) => e.start <= from && from < e.end);

  if (current && isLive) {
    const text = `${toTime(busyUntil(events, from, true))}에 끝나요`;
    return current.kind === 'CLASS' ? { label: '수업 중', tone: 'class', text } : { label: '대여 중', tone: 'booked', text };
  }
  if (current) {
    const end = busyUntil(events, from, false);
    return { label: null, text: end >= CLOSE ? '빈 시간이 없어요' : `${toTime(end)}부터 비어 있어요` };
  }
  const next = events.find((e) => e.start > from);
  const text = next || isLive ? `${toTime(next ? next.start : CLOSE)}까지 비어 있어요` : '하루 종일 비어 있어요';
  return isLive ? { label: '사용 가능', tone: 'free', text } : { label: null, text };
}
