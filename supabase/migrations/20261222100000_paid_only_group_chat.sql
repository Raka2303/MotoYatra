-- The trip group chat is for paid riders only (and the organiser).
-- Approved riders who haven't paid no longer see announcements; the app asks
-- them to pay first, and the organiser can still message them privately.

drop policy "messages: members read" on public.messages;
create policy "messages: members read" on public.messages for select to authenticated
  using (public.is_trip_organiser(trip_id) or public.has_paid_for_trip(trip_id));

create or replace function public.mark_chat_read(p_trip_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_trip_organiser(p_trip_id) or public.has_paid_for_trip(p_trip_id)) then
    raise exception 'not_a_member' using errcode = 'insufficient_privilege';
  end if;
  insert into public.chat_reads (trip_id, profile_id, last_read_at)
    values (p_trip_id, (select auth.uid()), now())
  on conflict (trip_id, profile_id) do update set last_read_at = excluded.last_read_at;
end;
$$;

drop function public.is_approved_rider_for_trip(uuid);
