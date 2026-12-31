-- 교수 이름은 쓰는 화면이 없어 저장하지 않는다 (Supabase SQL Editor에서 한 번만 실행)
begin;

alter table public.class_schedule drop column professor_name;

commit;
