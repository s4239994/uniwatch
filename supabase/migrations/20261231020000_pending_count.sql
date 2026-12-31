-- How many more pages from one university are queued to be read (shown on its page).
create function public.pending_courses(p_university_id text) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.course_candidates where university_id = p_university_id and status = 'pending'
$$;
grant execute on function public.pending_courses(text) to anon, authenticated;
