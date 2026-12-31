import { supabase } from './supabase.js';
import { call, COLUMNS, toReservation } from './reservations.js';

/** 지금 로그인한 사람이 관리자인지. 화면 안내용이고 실제 권한은 DB가 막는다 */
export const isAdmin = () => call('is_admin');

/** 기간 안에 자리를 잡고 있는 예약과 승인 대기 */
export async function getActiveReservations(from, to) {
  const { data, error } = await supabase
    .from('reservation_view')
    .select(COLUMNS)
    .in('display_status', ['PENDING', 'APPROVED'])
    .gte('use_date', from)
    .lte('use_date', to)
    .order('use_date')
    .order('start_time');
  if (error) throw error;
  return data.map(toReservation);
}

export const HISTORY_LIMIT = 100;

/** 신청 관리 목록. 승인 대기는 빠른 날짜부터, 나머지는 최근에 처리한 것부터 */
export async function getRequests(status) {
  const query = supabase.from('reservation_view').select(COLUMNS).eq('display_status', status);
  const { data, error } = await (status === 'PENDING'
    ? query.order('use_date').order('start_time')
    : query.order('processed_at', { ascending: false }).limit(HISTORY_LIMIT));
  if (error) throw error;
  return data.map(toReservation);
}

export const approveReservation = (id) => call('approve_reservation', { p_reservation_id: id });

export const rejectReservation = (id, reason) =>
  call('reject_reservation', { p_reservation_id: id, p_reason: reason });

/** 기간과 겹치는 학기 */
export async function getTerms(from, to) {
  const { data, error } = await supabase
    .from('academic_term')
    .select('start_date, end_date')
    .lte('start_date', to)
    .gte('end_date', from);
  if (error) throw error;
  return data.map((row) => ({ start: row.start_date, end: row.end_date }));
}

/** 바로 승인 상태로 등록한다. until이 있으면 그날까지 매주 반복하고, 날짜마다 결과를 돌려준다 */
export async function createByAdmin(r, until) {
  const args = {
    p_classroom_id: r.classroomId,
    p_start_time: r.start,
    p_end_time: r.end,
    p_name: r.name,
    p_affiliation: r.affiliation,
    p_phone: r.phone || null,
    p_headcount: r.headcount,
    p_purpose: r.purpose,
  };
  if (!until) {
    await call('admin_create_reservation', { ...args, p_use_date: r.date });
    return [{ date: r.date, created: true }];
  }
  const rows = await call('admin_create_weekly_reservation', { ...args, p_first_date: r.date, p_last_date: until });
  return rows.map((row) => ({ date: row.use_date, created: row.created, message: row.message }));
}
