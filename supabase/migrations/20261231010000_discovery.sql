-- Worldwide expansion: pages found by discovery, waiting to be imported as courses.

alter table public.courses add column read_by text; -- adapter | jsonld | ai (null = adapter seed)

create table public.course_candidates (
  url text primary key,
  university_id text not null,
  university_name text not null,
  discovered_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'imported', 'rejected', 'failed')),
  reason text,
  tries int not null default 0,
  updated_at timestamptz
);
create index on public.course_candidates (status, discovered_at);

create table public.discovery_progress (
  university_id text primary key,
  website text,
  checked_at timestamptz not null default now(),
  found int not null default 0
);

alter table public.course_candidates enable row level security;
alter table public.discovery_progress enable row level security;
create policy "admins read candidates" on public.course_candidates for select using (public.is_admin());
create policy "admins read discovery" on public.discovery_progress for select using (public.is_admin());

-- Which universities have course details (for search badges), without loading every course.
create view public.universities_with_courses with (security_invoker = true) as
  select university_id, count(*)::int as courses from public.courses group by university_id;
grant select on public.universities_with_courses to anon, authenticated;

-- The public view gains read_by.
create or replace view public.courses_public with (security_invoker = true) as
  select id, university_id, university_name, url, study_area, level, facts, status, popular,
         last_checked_at, last_changed_at, fail_count, retry_at, flagged, "similar", read_by
  from public.courses;
grant select on public.courses_public to anon, authenticated;

-- Coverage numbers for the admin page.
create function public.coverage() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'universities_checked', (select count(*) from public.discovery_progress),
    'universities_with_courses', (select count(distinct university_id) from public.courses),
    'courses', (select count(*) from public.courses),
    'pending', (select count(*) from public.course_candidates where status = 'pending'),
    'rejected', (select count(*) from public.course_candidates where status in ('rejected', 'failed'))
  )
$$;
grant execute on function public.coverage() to anon, authenticated;
