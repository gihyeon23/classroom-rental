import { supabase } from './supabase.js';

export const COLUMNS =
  'reservation_id, classroom_id, room_number, applicant_name, affiliation, phone, headcount, purpose, use_date, start_time, end_time, display_status, status_reason';

export const toReservation = (row) => ({
  id: row.reservation_id,
  classroomId: row.classroom_id,
  roomNumber: row.room_number,
  name: row.applicant_name,
  affiliation: row.affiliation,
  phone: row.phone ?? '',
  headcount: row.headcount,
  purpose: row.purpose,
  date: row.use_date,
  start: row.start_time.slice(0, 5),
  end: row.end_time.slice(0, 5),
  status: row.display_status,
  reason: row.status_reason,
});

export async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data;
}

/** 내 정보. 지난 신청에서 적은 이름, 소속, 연락처가 들어 있다 */
export async function getMyProfile(authUserId) {
  const { data, error } = await supabase
    .from('app_user')
    .select('app_user_id, name, affiliation, phone')
    .eq('auth_user_id', authUserId)
    .single();
  if (error) throw error;
  return { id: data.app_user_id, name: data.name ?? '', affiliation: data.affiliation ?? '', phone: data.phone ?? '' };
}

/** 내 신청. 최근에 신청한 것부터 */
export async function getMyReservations(authUserId) {
  // 관리자는 모든 예약을 읽을 수 있어서 내 것만 직접 거른다
  const { id } = await getMyProfile(authUserId);
  const { data, error } = await supabase
    .from('reservation_view')
    .select(COLUMNS)
    .eq('app_user_id', id)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map(toReservation);
}

/** 내 신청 한 건. 없거나 내 것이 아니면 null */
export async function getMyReservation(authUserId, reservationId) {
  if (!/^\d{1,15}$/.test(reservationId)) return null;
  const { id } = await getMyProfile(authUserId);
  const { data, error } = await supabase
    .from('reservation_view')
    .select(COLUMNS)
    .eq('app_user_id', id)
    .eq('reservation_id', reservationId)
    .maybeSingle();
  if (error) throw error;
  return data && toReservation(data);
}

const toArgs = (r) => ({
  p_classroom_id: r.classroomId,
  p_use_date: r.date,
  p_start_time: r.start,
  p_end_time: r.end,
  p_name: r.name,
  p_affiliation: r.affiliation,
  p_phone: r.phone,
  p_headcount: r.headcount,
  p_purpose: r.purpose,
});

export const createReservation = (request, agree) =>
  call('create_reservation', { ...toArgs(request), p_agree: agree });

export const updateMyReservation = (id, request) =>
  call('update_my_reservation', { p_reservation_id: id, ...toArgs(request) });

export const cancelMyReservation = (id) => call('cancel_my_reservation', { p_reservation_id: id });
