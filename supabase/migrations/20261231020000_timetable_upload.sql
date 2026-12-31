-- 시간표 업로드. 업로드한 수업과 직접 넣은 수업을 구분한다 (Supabase SQL Editor에서 한 번만 실행)
begin;

-- 구분하지 않고 넣으면 MANUAL이다. 업로드는 MANUAL을 바꾸거나 지우지 않는다
alter table public.class_schedule
  add column source varchar(10) not null default 'MANUAL' check (source in ('MANUAL', 'UPLOAD'));

-- 지금 있는 수업은 대학원 수업만 빼고 업로드한 수업으로 표시한다.
-- 개수가 예상과 다르면 아무것도 바꾸지 않고 멈춘다
do $$
declare v_manual int;
begin
  if not exists (select 1 from public.class_schedule) then return; end if;
  select count(*) into v_manual from public.class_schedule
  where course_name in ('대학원 수업', '정보기술대학원 수업');
  if v_manual <> 13 then
    raise exception '대학원 수업이 13개여야 하는데 %개예요. 확인한 뒤 다시 실행해 주세요.', v_manual;
  end if;
  -- 시간이 바뀌지 않으므로 예약과 겹치는지 다시 검사하지 않는다
  alter table public.class_schedule disable trigger class_schedule_check;
  update public.class_schedule set source = 'UPLOAD'
  where course_name not in ('대학원 수업', '정보기술대학원 수업');
  alter table public.class_schedule enable trigger class_schedule_check;
end $$;

-- 그 학기의 "업로드한 수업"을 p_classes와 같게 만든다. p_classes는 파일에서 고른 수업 전체다.
-- 이미 있는 수업은 그대로 둬서 휴강과 보강이 남는다. 직접 넣은 수업은 건드리지 않는다.
-- 학기가 없으면 p_start_date, p_end_date로 만든다. 하나라도 겹치면 모두 취소된다
create function public.apply_timetable(
  p_academic_year int, p_semester text, p_start_date date, p_end_date date, p_classes jsonb
) returns table (inserted int, deleted int, total int)
language plpgsql security definer set search_path = '' as $$
declare v_term bigint; v_clash text;
begin
  perform public.assert_admin();
  if jsonb_array_length(p_classes) = 0 then raise exception '넣을 수업이 없어요.'; end if;

  select t.academic_term_id into v_term from public.academic_term t
  where t.academic_year = p_academic_year and t.semester = p_semester for update;
  if v_term is null then
    if p_start_date is null or p_end_date is null or p_start_date > p_end_date then
      raise exception '학기 시작일과 종료일을 확인해 주세요.';
    end if;
    begin
      insert into public.academic_term (academic_year, semester, start_date, end_date)
      values (p_academic_year, p_semester, p_start_date, p_end_date)
      returning academic_term_id into v_term;
    exception when exclusion_violation then
      raise exception '다른 학기와 기간이 겹쳐요. 시작일과 종료일을 확인해 주세요.' using errcode = '23P01';
    end;
  end if;

  select string_agg(format('%s호 %s %s~%s', r.room_number, s.course_name,
                           to_char(s.start_time, 'HH24:MI'), to_char(s.end_time, 'HH24:MI')), ', ')
  into v_clash
  from public.class_schedule s join public.classroom r using (classroom_id)
  where s.academic_term_id = v_term and s.source = 'MANUAL'
    and exists (select 1 from jsonb_to_recordset(p_classes) as c (classroom_id bigint, day_of_week int, start_time time, end_time time)
                where c.classroom_id = s.classroom_id and c.day_of_week = s.day_of_week
                  and c.start_time < s.end_time and s.start_time < c.end_time);
  if v_clash is not null then
    raise exception '직접 넣은 수업과 겹쳐요: %', v_clash using errcode = '23P01';
  end if;

  -- 띄어쓰기만 다른 과목 이름은 같은 수업으로 본다
  delete from public.class_schedule s
  where s.academic_term_id = v_term and s.source = 'UPLOAD'
    and not exists (select 1 from jsonb_to_recordset(p_classes) as c (classroom_id bigint, day_of_week int, start_time time, end_time time, course_name text)
                    where c.classroom_id = s.classroom_id and c.day_of_week = s.day_of_week
                      and c.start_time = s.start_time and c.end_time = s.end_time
                      and replace(c.course_name, ' ', '') = replace(s.course_name, ' ', ''));
  get diagnostics deleted = row_count;

  begin
    insert into public.class_schedule (academic_term_id, classroom_id, day_of_week, start_time, end_time, course_name, section, source)
    select v_term, c.classroom_id, c.day_of_week, c.start_time, c.end_time, c.course_name, c.section, 'UPLOAD'
    from jsonb_to_recordset(p_classes) as c (
      classroom_id bigint, day_of_week int, start_time time, end_time time, course_name text, section text)
    where not exists (select 1 from public.class_schedule s
                      where s.academic_term_id = v_term and s.source = 'UPLOAD'
                        and s.classroom_id = c.classroom_id and s.day_of_week = c.day_of_week
                        and s.start_time = c.start_time and s.end_time = c.end_time);
    get diagnostics inserted = row_count;
  exception when exclusion_violation then
    if sqlerrm like '%겹치는 예약%' then raise; end if;
    raise exception '같은 강의실에 시간이 겹치는 수업이 있어요. 파일을 다시 올려 확인해 주세요.' using errcode = '23P01';
  end;

  select count(*) into total from public.class_schedule s where s.academic_term_id = v_term;
  return next;
end $$;

revoke execute on function public.apply_timetable(int, text, date, date, jsonb) from public, anon;
grant execute on function public.apply_timetable(int, text, date, date, jsonb) to authenticated;

commit;
