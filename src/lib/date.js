// 날짜는 'YYYY-MM-DD', 시각은 자정부터 센 분(minutes)으로 다룬다. 모두 한국 시간이다.
export const BOOKING_DAYS = 30;

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

const seoulFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function seoulNow(instant = new Date()) {
  const p = Object.fromEntries(seoulFormat.formatToParts(instant).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

const toUtc = (date) => new Date(`${date}T00:00:00Z`);

export function addDays(date, days) {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function dateParts(date) {
  const d = toUtc(date);
  return { month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: WEEKDAYS[d.getUTCDay()] };
}

export function formatDate(date) {
  const { month, day, weekday } = dateParts(date);
  return `${month}월 ${day}일 ${weekday}요일`;
}

/** 3월 10일 (수) */
export function shortDate(date) {
  const { month, day, weekday } = dateParts(date);
  return `${month}월 ${day}일 (${weekday})`;
}

export const isDate = (text) => /^\d{4}-\d{2}-\d{2}$/.test(text ?? '') && !Number.isNaN(Date.parse(text));

const isWeekend = (date) => [0, 6].includes(toUtc(date).getUTCDay());

/** 주말을 건너뛴 다음(step 1) 또는 이전(step -1) 평일 */
export function nextWeekday(date, step) {
  let d = addDays(date, step);
  while (isWeekend(d)) d = addDays(d, step);
  return d;
}

/** 신청할 수 있는 날짜인지. 오늘부터 30일 뒤까지의 평일 */
export function isBookable(date, today) {
  return date >= today && date <= addDays(today, BOOKING_DAYS) && !isWeekend(date);
}

/** 주소의 날짜가 잘못됐거나 신청할 수 없으면 가장 가까운 평일로 바꾼다 */
export function resolveDate(param, today) {
  if (isDate(param) && isBookable(param, today)) return param;
  return isWeekend(today) ? nextWeekday(today, 1) : today;
}

/** 그 날짜가 있는 주의 월~금 */
export function weekOf(date) {
  const monday = addDays(date, 1 - (toUtc(date).getUTCDay() || 7));
  return [0, 1, 2, 3, 4].map((n) => addDays(monday, n));
}

/** 'YYYY-MM' 달력에 보이는 주. 일요일부터 시작한다 */
export function monthWeeks(month) {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const weeks = [];
  for (let d = addDays(first, -toUtc(first).getUTCDay()); d <= last; d = addDays(d, 7)) {
    weeks.push([0, 1, 2, 3, 4, 5, 6].map((n) => addDays(d, n)));
  }
  return weeks;
}

export function addMonths(month, count) {
  const d = toUtc(`${month}-01`);
  d.setUTCMonth(d.getUTCMonth() + count);
  return d.toISOString().slice(0, 7);
}

export function toMinutes(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function toTime(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
