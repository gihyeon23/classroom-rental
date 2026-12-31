-- 시간표 업로드 적용. 지우기와 넣기를 한 번에 처리한다 (Supabase SQL Editor에서 한 번만 실행)
begin;

-- p_delete_ids: 지울 기존 수업, p_classes: 새로 넣을 수업
-- 학기가 없으면 p_start_date, p_end_date로 만든다. 이미 있으면 기간은 바꾸지 않는다
-- 하나라도 겹치면 모두 취소된다
create function public.apply_timetable(
  p_academic_year int, p_semester text, p_start_date date, p_end_date date,
  p_delete_ids bigint[], p_classes jsonb
) returns int language plpgsql security definer set search_path = '' as $$
declare v_term bigint; v_count int;
begin
  perform public.assert_admin();

  select academic_term_id into v_term from public.academic_term
  where academic_year = p_academic_year and semester = p_semester for update;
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

  delete from public.class_schedule
  where academic_term_id = v_term and class_schedule_id = any (p_delete_ids);

  begin
    insert into public.class_schedule (academic_term_id, classroom_id, day_of_week, start_time, end_time, course_name, section)
    select v_term, c.classroom_id, c.day_of_week, c.start_time, c.end_time, c.course_name, c.section
    from jsonb_to_recordset(p_classes) as c (
      classroom_id bigint, day_of_week int, start_time time, end_time time, course_name text, section text);
    get diagnostics v_count = row_count;
  exception when exclusion_violation then
    if sqlerrm like '%겹치는 예약%' then raise; end if;
    raise exception '같은 강의실에 시간이 겹치는 수업이 있어요. 파일을 다시 올려 확인해 주세요.' using errcode = '23P01';
  end;
  return v_count;
end $$;

revoke execute on function public.apply_timetable(int, text, date, date, bigint[], jsonb) from public, anon;
grant execute on function public.apply_timetable(int, text, date, date, bigint[], jsonb) to authenticated;

commit;
