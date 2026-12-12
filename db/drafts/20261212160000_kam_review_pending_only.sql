-- DRAFT: not applied. Belongs in connectiqo_web-portal/supabase/migrations
-- (next to 20261212145319_record_kam_feature), not in this repo.
--
-- A KAM may decide an application only once: pending -> approved | rejected.
-- Reversing a decision (approved -> rejected, anything -> pending) is refused
-- for KAMs; admins, the server (no auth.uid()) and the release triggers
-- (pg_trigger_depth() > 1) are unaffected and can still reopen one.
--
-- Why: once approved, the brand can see and act on the application
-- (shortlist/accept). A KAM flipping it to rejected afterwards would make it
-- vanish from the brand's view mid-process.
--
-- Only the KAM branch changes; everything else is the live function as of
-- 2026-12-12, unchanged.

create or replace function public.campaign_application_guard_kam_review()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_kam_fields constant text[] := array['kam_review_status', 'kam_reviewed_by', 'kam_reviewed_at'];
begin
  -- The release triggers, the server (no signed-in user) and admins are not limited.
  if pg_trigger_depth() > 1 or auth.uid() is null or public.is_admin() then
    return new;
  end if;

  if public.is_active_kam_for_campaign(old.campaign_id) then
    if (to_jsonb(new) - v_kam_fields) is distinct from (to_jsonb(old) - v_kam_fields) then
      raise exception 'A KAM can only change the review of an application';
    end if;
    if new.kam_review_status is distinct from old.kam_review_status then
      -- NEW: one decision per application, made from pending.
      if old.kam_review_status is distinct from 'pending' then
        raise exception 'This application has already been reviewed. Ask an admin to reopen it.';
      end if;
      if new.kam_review_status not in ('approved', 'rejected') then
        raise exception 'A KAM can only approve or reject an application';
      end if;
      new.kam_reviewed_by := auth.uid();
      new.kam_reviewed_at := now();
    else
      new.kam_reviewed_by := old.kam_reviewed_by;
      new.kam_reviewed_at := old.kam_reviewed_at;
    end if;
    return new;
  end if;

  if (to_jsonb(new) -> 'kam_review_status', to_jsonb(new) -> 'kam_reviewed_by', to_jsonb(new) -> 'kam_reviewed_at')
     is distinct from
     (to_jsonb(old) -> 'kam_review_status', to_jsonb(old) -> 'kam_reviewed_by', to_jsonb(old) -> 'kam_reviewed_at') then
    raise exception 'Only the company''s KAM can change the review of an application';
  end if;
  return new;
end;
$function$;

-- Trigger functions can't be called through /rest/v1/rpc anyway, but this
-- clears the advisor warning for this one.
revoke execute on function public.campaign_application_guard_kam_review() from public, anon, authenticated;
