-- KAM review of uploaded campaign videos — the same flow as applications.
--
-- Every watermarked upload of a company that has an active KAM waits for that
-- KAM before the brand can see it:
--   approved          -> the brand sees it and is emailed (as on upload before)
--   changes_requested -> "Review": the brand never sees it; the creator gets the
--                        KAM's reason as a revision request and can upload
--                        again, which waits for the KAM again
--   rejected          -> final: the brand never sees it; the creator gets the
--                        reason and can't upload again for this application
-- Companies without an active KAM are unchanged: uploads are approved at once.
-- Uploads that exist before this migration count as approved.

begin;

-- 1. Review columns -----------------------------------------------------------
alter table public.campaign_submissions
  add column kam_review_status text not null default 'approved'
    check (kam_review_status in ('pending', 'approved', 'changes_requested', 'rejected')),
  add column kam_feedback text,
  add column kam_reviewed_by uuid references public.kam_users(id) on delete set null,
  add column kam_reviewed_at timestamptz;

create index campaign_submissions_kam_pending_idx
  on public.campaign_submissions (submitted_at)
  where kam_review_status = 'pending';

-- 2. Helpers -----------------------------------------------------------------
create or replace function public.submission_company(p_application uuid)
returns uuid
language sql stable security definer set search_path to 'public'
as $$
  select c.brand_id
  from public.campaign_applications a
  join public.campaigns c on c.id = a.campaign_id
  where a.id = p_application;
$$;

create or replace function public.is_active_kam_for_application(p_application uuid)
returns boolean
language sql stable security definer set search_path to 'public'
as $$
  select public.is_active_kam_for_company(public.submission_company(p_application));
$$;

-- 3. Review state and the KAM's limits -----------------------------------------
create or replace function public.campaign_submission_kam_review()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_company constant uuid := public.submission_company(new.application_id);
  v_kam_fields constant text[] := array['kam_review_status', 'kam_feedback', 'kam_reviewed_by', 'kam_reviewed_at'];
begin
  if tg_op = 'INSERT' then
    new.kam_review_status := case when public.company_has_active_kam(v_company) then 'pending' else 'approved' end;
    new.kam_feedback := null;
    new.kam_reviewed_by := null;
    new.kam_reviewed_at := null;
    return new;
  end if;

  if pg_trigger_depth() > 1 or auth.uid() is null or public.is_admin() then
    null;  -- the release, the server (transcoder) and admins are not limited
  elsif public.is_active_kam_for_company(v_company) then
    if (to_jsonb(new) - v_kam_fields) is distinct from (to_jsonb(old) - v_kam_fields) then
      raise exception 'A KAM can only change the review of a video';
    end if;
    if new.kam_review_status is not distinct from old.kam_review_status then
      raise exception 'Choose approve or reject';
    end if;
    if old.kam_review_status <> 'pending' or old.status <> 'submitted'
       or new.kam_review_status not in ('approved', 'changes_requested', 'rejected') then
      raise exception 'Only a video waiting for review can be decided';
    end if;
    new.kam_feedback := nullif(btrim(coalesce(new.kam_feedback, '')), '');
    if new.kam_review_status = 'approved' then
      new.kam_feedback := null;
    else
      if new.kam_feedback is null then
        raise exception 'Give the creator a reason';
      end if;
      -- The creator sees the reason through the existing feedback field.
      new.feedback := new.kam_feedback;
      new.status := case new.kam_review_status when 'rejected' then 'rejected' else 'revision_requested' end;
    end if;
    new.kam_reviewed_by := auth.uid();
    new.kam_reviewed_at := now();
    return new;
  elsif (to_jsonb(new) -> 'kam_review_status', to_jsonb(new) -> 'kam_feedback', to_jsonb(new) -> 'kam_reviewed_by', to_jsonb(new) -> 'kam_reviewed_at')
        is distinct from
        (to_jsonb(old) -> 'kam_review_status', to_jsonb(old) -> 'kam_feedback', to_jsonb(old) -> 'kam_reviewed_by', to_jsonb(old) -> 'kam_reviewed_at') then
    raise exception 'Only the company''s KAM can review a video';
  end if;

  -- Each new upload (watermarking finished) goes to the KAM again.
  if new.status = 'submitted' and old.status is distinct from 'submitted' then
    new.kam_review_status := case when public.company_has_active_kam(v_company) then 'pending' else 'approved' end;
    new.kam_feedback := null;
    new.kam_reviewed_by := null;
    new.kam_reviewed_at := null;
  end if;
  return new;
end;
$$;

-- Runs after campaign_submissions_column_guard (BEFORE triggers fire in name order).
create trigger campaign_submissions_kam_review
  before insert or update on public.campaign_submissions
  for each row execute function public.campaign_submission_kam_review();

-- The existing column guard rejected anyone but the creator, brand and admin;
-- let the KAM through to the trigger above, which limits them.
create or replace function public.enforce_campaign_submission_column_guard()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if public.is_admin() then
    return new;
  end if;

  if auth.uid() = old.creator_id then
    if new.watermarked_video_url is distinct from old.watermarked_video_url
       or new.watermarked_storage_path is distinct from old.watermarked_storage_path
       or new.thumbnail_url is distinct from old.thumbnail_url
       or new.feedback is distinct from old.feedback
       or new.reviewed_at is distinct from old.reviewed_at
    then
      raise exception 'Not allowed to modify this field directly';
    end if;
    return new;
  end if;

  if exists (
    select 1 from campaign_applications a
    join campaigns c on c.id = a.campaign_id
    where a.id = old.application_id and c.brand_id = auth.uid()
  ) then
    if new.original_storage_path is distinct from old.original_storage_path
       or new.watermarked_storage_path is distinct from old.watermarked_storage_path
       or new.watermarked_video_url is distinct from old.watermarked_video_url
       or new.thumbnail_url is distinct from old.thumbnail_url
       or new.creator_id is distinct from old.creator_id
       or new.application_id is distinct from old.application_id
    then
      raise exception 'Not allowed to modify this field directly';
    end if;
    return new;
  end if;

  if public.is_active_kam_for_application(old.application_id) then
    return new;  -- limited by campaign_submission_kam_review
  end if;

  raise exception 'Not authorized to update this submission';
end;
$$;

-- 4. Who sees and changes what ------------------------------------------------
drop policy campaign_submissions_select on public.campaign_submissions;
create policy campaign_submissions_select on public.campaign_submissions
  for select using (
    creator_id = auth.uid()
    or public.is_admin()
    or public.is_active_kam_for_application(application_id)
    or (kam_review_status = 'approved' and exists (
      select 1 from public.campaign_applications a
      join public.campaigns c on c.id = a.campaign_id
      where a.id = campaign_submissions.application_id and c.brand_id = auth.uid()))
  );

drop policy campaign_submissions_update_by_brand on public.campaign_submissions;
create policy campaign_submissions_update_by_brand on public.campaign_submissions
  for update
  using (kam_review_status = 'approved' and exists (
    select 1 from public.campaign_applications a
    join public.campaigns c on c.id = a.campaign_id
    where a.id = campaign_submissions.application_id and c.brand_id = auth.uid()))
  with check (exists (
    select 1 from public.campaign_applications a
    join public.campaigns c on c.id = a.campaign_id
    where a.id = campaign_submissions.application_id and c.brand_id = auth.uid()));

create policy campaign_submissions_update_by_kam on public.campaign_submissions
  for update
  using (public.is_active_kam_for_application(application_id))
  with check (public.is_active_kam_for_application(application_id));

-- 5. Email the brand when a video reaches them, not on upload -----------------
create or replace function public.trg_email_brand_new_submission()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_brand uuid;
  v_payload jsonb;
begin
  if new.status <> 'submitted' or new.kam_review_status <> 'approved' then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.status = 'submitted' and old.kam_review_status = 'approved' then
    return null;  -- already with the brand
  end if;

  begin
    select c.brand_id,
           jsonb_build_object(
             'company_name', b.company_name,
             'campaign_id', c.id,
             'campaign_title', c.title,
             'creator_name', cp.name
           )
      into v_brand, v_payload
      from public.campaign_applications a
      join public.campaigns c on c.id = a.campaign_id
      left join public.brand_profiles b on b.id = c.brand_id
      left join public.profiles cp on cp.id = new.creator_id
      where a.id = new.application_id;

    if v_brand is not null then
      perform public.enqueue_email('brand', 'brand_new_submission', v_brand, v_payload,
        'brand_new_submission:' || new.id || ':' || extract(epoch from clock_timestamp()));
    end if;
  exception when others then
    raise warning 'brand_new_submission email not queued: %', sqlerrm;  -- never block a submission
  end;
  return null;
end;
$$;

drop trigger campaign_submissions_email_new on public.campaign_submissions;
create trigger campaign_submissions_email_new
  after insert or update of status, kam_review_status on public.campaign_submissions
  for each row execute function public.trg_email_brand_new_submission();

-- 6. No KAM any more -> waiting videos go to the brand, like applications ------
create or replace function public.release_unreviewed_applications(p_company uuid)
returns integer
language plpgsql security definer set search_path to 'public'
as $$
declare
  v_count integer;
begin
  if p_company is null or public.company_has_active_kam(p_company) then
    return 0;
  end if;
  update public.campaign_applications a
  set kam_review_status = 'approved', kam_reviewed_at = now(), kam_reviewed_by = null
  from public.campaigns c
  where c.id = a.campaign_id
    and c.brand_id = p_company
    and a.kam_review_status = 'pending';
  get diagnostics v_count = row_count;

  update public.campaign_submissions s
  set kam_review_status = 'approved', kam_reviewed_at = now(), kam_reviewed_by = null
  from public.campaign_applications a
  join public.campaigns c on c.id = a.campaign_id
  where a.id = s.application_id
    and c.brand_id = p_company
    and s.kam_review_status = 'pending';

  return v_count;
end;
$$;

-- Trigger functions are not meant to be called directly.
revoke execute on function public.campaign_submission_kam_review() from public, anon, authenticated;

commit;
