// 주소로 주고받는 신청 정보: room, date, start, end
// edit(수정할 신청)과 from(거절돼서 다시 신청할 신청)은 시간을 다시 고르는 동안에도 이어진다

export function modeOf(params) {
  if (params.get('edit')) return { edit: params.get('edit') };
  if (params.get('from')) return { from: params.get('from') };
  return {};
}

const query = (values) => new URLSearchParams(Object.entries(values).filter(([, v]) => v != null)).toString();

export const statusPath = (date, mode = {}) => `/?${query({ date, ...mode })}`;

export const timetablePath = (room, { date, start, end }, mode = {}) =>
  `/rooms/${encodeURIComponent(room)}?${query({ date, start, end, ...mode })}`;

export const requestPath = (room, { date, start, end }, mode = {}) =>
  `/request?${query({ room, date, start, end, ...mode })}`;

/** 신청서 주소에서 고른 시간을 읽는다. 모양이 잘못됐으면 null */
export function readBooking(params) {
  const [room, date, start, end] = ['room', 'date', 'start', 'end'].map((k) => params.get(k) ?? '');
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  const ok =
    /^\d+$/.test(room) &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) &&
    time.test(start) &&
    time.test(end) &&
    start < end;
  return ok ? { room, date, start, end } : null;
}
