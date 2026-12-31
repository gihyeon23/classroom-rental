import { supabase } from './supabase.js';

const toClassroom = (row) => ({
  id: row.classroom_id,
  roomNumber: row.room_number,
  capacity: row.capacity,
  rentable: row.rentable,
});

const COLUMNS = 'classroom_id, room_number, capacity, rentable';

/** 빌릴 수 있는 강의실만 번호 순으로 */
export async function getRentableClassrooms() {
  const { data, error } = await supabase
    .from('classroom')
    .select(COLUMNS)
    .eq('rentable', true)
    .order('room_number');
  if (error) throw error;
  return data.map(toClassroom);
}

/** 관리자용. 빌릴 수 없는 강의실도 포함한다 */
export async function getAllClassrooms() {
  const { data, error } = await supabase.from('classroom').select(COLUMNS).order('room_number');
  if (error) throw error;
  return data.map(toClassroom);
}

/** 없는 강의실이면 null */
export async function getClassroom(id) {
  if (!/^\d{1,15}$/.test(id)) return null;
  const { data, error } = await supabase
    .from('classroom')
    .select(COLUMNS)
    .eq('classroom_id', id)
    .maybeSingle();
  if (error) throw error;
  return data && toClassroom(data);
}
