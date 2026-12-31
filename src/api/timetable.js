import { supabase } from './supabase.js';

/** 하루 일정. kind: CLASS(수업), APPROVED(예약), PENDING(승인 대기) */
export async function getTimetable(date) {
  const { data, error } = await supabase.rpc('get_timetable', { p_date: date });
  if (error) throw error;
  return data.map((row) => ({
    classroomId: row.classroom_id,
    kind: row.kind,
    start: row.start_time.slice(0, 5),
    end: row.end_time.slice(0, 5),
    title: row.title,
    scheduleId: row.class_schedule_id,
    exceptionId: row.class_exception_id,
  }));
}
