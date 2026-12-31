import { addDays, shortDate, toMinutes } from '../lib/date.js';
import { supabase } from './supabase.js';
import { getTimetable } from './timetable.js';

// 수업은 get_timetable에서 온 모양을 쓴다.
// exceptionId가 있으면 하루만 있는 보강이고, 없으면 매주 있는 수업이다.

const canceledRow = (scheduleId, date) => ({
  type: 'CANCELED',
  class_schedule_id: scheduleId,
  exception_date: date,
  classroom_id: null,
  start_time: null,
  end_time: null,
  title: null,
});

const makeupRow = (scheduleId, title, to) => ({
  type: 'MAKEUP',
  class_schedule_id: scheduleId,
  exception_date: to.date,
  classroom_id: to.classroomId,
  start_time: to.start,
  end_time: to.end,
  title,
});

// 한 번에 넣어서 하나라도 겹치면 모두 취소된다. 휴강을 먼저 넣어야 원래 자리와 겹친다고 보지 않는다
async function insertExceptions(rows) {
  const { error } = await supabase.from('class_exception').insert(rows);
  if (error) throw error;
}

async function deleteException(id) {
  const { data, error } = await supabase
    .from('class_exception')
    .delete()
    .eq('class_exception_id', id)
    .select('class_exception_id');
  if (error) throw error;
  if (data.length === 0) throw new Error('이미 바뀐 일정이에요. 새로고침한 뒤 다시 해 주세요.');
}

/** 그날 수업을 없앤다 */
export async function cancelClass(item, date) {
  if (item.exceptionId) await deleteException(item.exceptionId);
  else await insertExceptions([canceledRow(item.scheduleId, date)]);
}

/** 그날 수업만 옮긴다 */
export async function moveClassOnce(item, date, to) {
  if (!item.exceptionId) {
    await insertExceptions([canceledRow(item.scheduleId, date), makeupRow(item.scheduleId, item.title, to)]);
    return;
  }
  // 보강은 고칠 수 없어서 지우고 다시 넣는다. 실패하면 원래대로 되돌린다
  await deleteException(item.exceptionId);
  try {
    await insertExceptions([makeupRow(item.scheduleId, item.title, to)]);
  } catch (error) {
    try {
      await insertExceptions([makeupRow(item.scheduleId, item.title, { ...item, date })]);
    } catch {
      throw new Error(`변경하지 못했고 원래 일정도 사라졌어요. ${shortDate(date)} ${item.title} 수업을 확인해 주세요.`);
    }
    throw error;
  }
}

/**
 * 그날부터 학기 끝까지 매주 옮긴다.
 * 지난 수업 기록이 바뀌지 않게 시간표는 그대로 두고 주마다 휴강과 보강을 넣는다.
 * 이미 휴강했거나 따로 옮긴 주는 건드리지 않는다. 옮긴 날짜 수를 돌려준다
 */
export async function moveClassWeekly(item, date, to) {
  const [schedule, exceptions] = await Promise.all([
    supabase
      .from('class_schedule')
      .select('academic_term(end_date)')
      .eq('class_schedule_id', item.scheduleId)
      .single(),
    supabase
      .from('class_exception')
      .select('exception_date')
      .eq('type', 'CANCELED')
      .eq('class_schedule_id', item.scheduleId)
      .gte('exception_date', date),
  ]);
  if (schedule.error) throw schedule.error;
  if (exceptions.error) throw exceptions.error;

  const skip = new Set(exceptions.data.map((row) => row.exception_date));
  const shift = Math.round((Date.parse(to.date) - Date.parse(date)) / 86_400_000);
  const dates = [];
  for (let d = date; d <= schedule.data.academic_term.end_date; d = addDays(d, 7)) if (!skip.has(d)) dates.push(d);
  const targets = dates.map((d) => ({ ...to, date: addDays(d, shift) }));

  try {
    await insertExceptions([
      ...dates.map((d) => canceledRow(item.scheduleId, d)),
      ...targets.map((target) => makeupRow(item.scheduleId, item.title, target)),
    ]);
  } catch (error) {
    // DB는 어느 날이 겹치는지 알려주지 않아서 직접 찾아 준다
    const clashes = await findClashes(item.scheduleId, targets).catch(() => []);
    if (clashes.length === 0) throw error;
    throw new Error(`겹치는 일정이 있어 바꾸지 않았어요: ${clashes.map(shortDate).join(', ')}`);
  }
  return dates.length;
}

async function findClashes(scheduleId, targets) {
  const days = await Promise.all(targets.map((t) => getTimetable(t.date)));
  return targets
    .filter((t, i) =>
      days[i].some(
        (e) =>
          e.classroomId === t.classroomId && e.start < t.end && t.start < e.end && e.scheduleId !== scheduleId,
      ),
    )
    .map((t) => t.date);
}

const NEEDS_SQL =
  '시간표 업로드에 필요한 DB 변경이 아직 없어요. supabase/migrations의 timetable_upload 파일을 먼저 실행해 주세요.';

/** 그 학기의 기간과 수업. 아직 없는 학기면 null */
export async function getTermClasses(year, semester) {
  const { data, error } = await supabase
    .from('academic_term')
    .select(
      'start_date, end_date, class_schedule(class_schedule_id, classroom_id, day_of_week, start_time, end_time, course_name, source)',
    )
    .eq('academic_year', year)
    .eq('semester', semester)
    .maybeSingle();
  if (error?.code === '42703') throw new Error(NEEDS_SQL);
  if (error) throw error;
  return (
    data && {
      start: data.start_date,
      end: data.end_date,
      classes: data.class_schedule.map((c) => ({
        id: c.class_schedule_id,
        classroomId: c.classroom_id,
        day: c.day_of_week,
        start: toMinutes(c.start_time),
        end: toMinutes(c.end_time),
        title: c.course_name,
        manual: c.source !== 'UPLOAD',
      })),
    }
  );
}

/**
 * 그 학기의 업로드한 수업을 classes와 같게 만든다. 직접 넣은 수업은 바뀌지 않는다.
 * 하나라도 겹치면 아무것도 바뀌지 않는다
 */
export async function applyTimetable({ year, semester, start, end, classes }) {
  const { data, error } = await supabase.rpc('apply_timetable', {
    p_academic_year: year,
    p_semester: semester,
    p_start_date: start,
    p_end_date: end,
    p_classes: classes,
  });
  if (error?.code === 'PGRST202') {
    throw new Error(NEEDS_SQL);
  }
  if (error) throw error;
  return data[0];
}
