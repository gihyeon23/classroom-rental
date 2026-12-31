-- 관리자 이메일 명단. 명단에 있으면 ADMIN, 없으면 USER (Supabase SQL Editor에서 한 번만 실행)
begin;

create table public.admin_email (
  email      varchar(255) primary key,
  memo       varchar(100),
  created_at timestamptz not null default now()
);

-- 화면에서는 읽지도 쓰지도 못한다. Supabase 대시보드에서만 관리한다
alter table public.admin_email enable row level security;
revoke all on public.admin_email from anon, authenticated;

-- 대문자나 앞뒤 공백 때문에 못 찾는 일을 막는다
create function public.normalize_admin_email() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.email := lower(trim(new.email));
  return new;
end $$;
create trigger admin_email_normalize before insert or update on public.admin_email
for each row execute function public.normalize_admin_email();

-- 명단에 맞춰 역할을 바꾼다. 인증된 이메일만 인정한다. p_auth_user_id가 null이면 전체
create function public.sync_admin_role(p_auth_user_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.app_user a set role = n.role
  from (select u.id, case when u.email_confirmed_at is not null
                           and exists (select 1 from public.admin_email e where e.email = lower(u.email))
                     then 'ADMIN' else 'USER' end as role
        from auth.users u) n
  where n.id = a.auth_user_id and a.role <> n.role
    and (p_auth_user_id is null or a.auth_user_id = p_auth_user_id);
$$;

-- 명단이 바뀔 때. 이미 가입한 사람에게도 바로 적용된다
create function public.on_admin_email_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.sync_admin_role(null);
  return null;
end $$;
create trigger admin_email_changed after insert or update or delete on public.admin_email
for each statement execute function public.on_admin_email_changed();

-- 처음 로그인하거나 이메일이 인증될 때. on_auth_user_created 다음에 실행되도록 이름을 정했다
create function public.on_auth_user_email_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.sync_admin_role(new.id);
  return null;
end $$;
create trigger on_auth_user_email_changed after insert or update of email, email_confirmed_at on auth.users
for each row execute function public.on_auth_user_email_changed();

revoke execute on function public.normalize_admin_email(), public.sync_admin_role(uuid),
  public.on_admin_email_changed(), public.on_auth_user_email_changed() from public, anon, authenticated;

commit;
