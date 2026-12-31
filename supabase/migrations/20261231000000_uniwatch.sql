-- Uniwatch schema: courses, change history, review queue, check log, cost tracking.
-- Students read courses anonymously; everything else is admin-only.

create table public.courses (
  id text primary key,
  university_id text not null,
  university_name text not null,
  url text not null,
  study_area text not null default 'Other',
  level text not null default 'Bachelor',
  facts jsonb not null,
  status text not null default 'ok' check (status in ('ok', 'pending_review', 'unverified', 'closed')),
  popular boolean not null default false,
  content_hash text,
  last_checked_at timestamptz,
  last_changed_at timestamptz,
  fail_count int not null default 0,
  retry_at timestamptz,
  flagged boolean not null default false,
  "similar" text[]
);
create index on public.courses (university_id);

create table public.history (
  id text primary key,
  course_id text not null references public.courses (id) on delete cascade,
  field text not null,
  old_value text,
  new_value text,
  at timestamptz not null default now(),
  source text not null,
  method text not null check (method in ('auto', 'second_read', 'admin_approved', 'undo')),
  undone_by text
);
create index on public.history (course_id, at desc);

create table public.reviews (
  id text primary key,
  course_id text not null references public.courses (id) on delete cascade,
  changes jsonb not null,
  reason text not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution text check (resolution in ('approved', 'rejected'))
);

create table public.check_logs (
  id text primary key,
  course_id text not null,
  at timestamptz not null default now(),
  outcome text not null,
  detail text not null default '',
  cost_usd numeric(10, 5) not null default 0
);
create index on public.check_logs (at desc);

create table public.alerts (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  message text not null
);

create table public.settings (key text primary key, value text not null);
insert into public.settings values ('monthly_limit_usd', '0'); -- free mode: paid reads never run

create table public.admins (email text primary key);

-- Students' activity: views (popular = checked weekly) and "stale on open" recheck requests.
create table public.course_views (
  course_id text not null references public.courses (id) on delete cascade,
  day date not null default current_date,
  views int not null default 0,
  primary key (course_id, day)
);
create table public.recheck_requests (
  course_id text primary key references public.courses (id) on delete cascade,
  requested_at timestamptz not null default now()
);

-- ---------- Access ----------
alter table public.courses enable row level security;
alter table public.history enable row level security;
alter table public.reviews enable row level security;
alter table public.check_logs enable row level security;
alter table public.alerts enable row level security;
alter table public.settings enable row level security;
alter table public.admins enable row level security;
alter table public.course_views enable row level security;
alter table public.recheck_requests enable row level security;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where email = (auth.jwt() ->> 'email'))
$$;

create policy "anyone reads courses" on public.courses for select using (true);
create policy "admins read history" on public.history for select using (public.is_admin());
create policy "admins read reviews" on public.reviews for select using (public.is_admin());
create policy "admins read logs" on public.check_logs for select using (public.is_admin());
create policy "admins read alerts" on public.alerts for select using (public.is_admin());
create policy "admins read settings" on public.settings for select using (public.is_admin());

-- Public view without internal fields.
create view public.courses_public with (security_invoker = true) as
  select id, university_id, university_name, url, study_area, level, facts, status, popular,
         last_checked_at, last_changed_at, fail_count, retry_at, flagged, "similar"
  from public.courses;
grant select on public.courses_public to anon, authenticated;

-- ---------- RPCs ----------
-- Called when a student opens a course page. Counts the view; queues a recheck if stale.
create function public.course_opened(p_course_id text, p_stale boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.courses where id = p_course_id) then return; end if;
  insert into public.course_views (course_id) values (p_course_id)
    on conflict (course_id, day) do update set views = least(public.course_views.views + 1, 100000);
  if p_stale then
    insert into public.recheck_requests (course_id) values (p_course_id) on conflict do nothing;
  end if;
end $$;
grant execute on function public.course_opened(text, boolean) to anon, authenticated;

-- Admin: publish or reject a review item (mirrors updater/admin.ts).
create function public.admin_resolve_review(p_review_id text, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.reviews; c public.courses; ch jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into r from public.reviews where id = p_review_id and resolution is null for update;
  if not found then raise exception 'Review item not found or already resolved'; end if;
  select * into c from public.courses where id = r.course_id for update;
  if p_decision = 'approved' then
    for ch in select * from jsonb_array_elements(r.changes) loop
      if ch ->> 'oldValue' is distinct from ch ->> 'newValue' then
        update public.courses set facts = jsonb_set(facts, array[ch ->> 'field'], to_jsonb(ch ->> 'newValue')), last_changed_at = now() where id = c.id;
        insert into public.history values ('h_' || gen_random_uuid(), c.id, ch ->> 'field', ch ->> 'oldValue', ch ->> 'newValue', now(), c.url, 'admin_approved', null);
      end if;
    end loop;
  end if;
  if c.status = 'pending_review' then
    update public.courses set status = 'ok' where id = c.id;
    insert into public.history values ('h_' || gen_random_uuid(), c.id, 'status', 'pending_review', 'ok', now(), c.url, 'admin_approved', null);
  end if;
  update public.reviews set resolution = p_decision, resolved_at = now() where id = r.id;
end $$;

-- Admin: one-click undo of any history entry (mirrors updater/admin.ts).
create function public.admin_undo(p_history_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare h public.history; new_id text := 'h_' || gen_random_uuid();
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into h from public.history where id = p_history_id for update;
  if not found then raise exception 'History entry not found'; end if;
  if h.undone_by is not null then raise exception 'Already undone'; end if;
  if h.field = 'status' then
    update public.courses set status = coalesce(h.old_value, 'ok'), last_changed_at = now() where id = h.course_id;
  elsif h.old_value is null then
    update public.courses set facts = facts - h.field, last_changed_at = now() where id = h.course_id;
  else
    update public.courses set facts = jsonb_set(facts, array[h.field], to_jsonb(h.old_value)), last_changed_at = now() where id = h.course_id;
  end if;
  insert into public.history values (new_id, h.course_id, h.field, h.new_value, h.old_value, now(), 'admin undo', 'undo', null);
  update public.history set undone_by = new_id where id = h.id;
end $$;

revoke execute on function public.admin_resolve_review(text, text) from anon;
revoke execute on function public.admin_undo(text) from anon;
grant execute on function public.admin_resolve_review(text, text) to authenticated;
grant execute on function public.admin_undo(text) to authenticated;
