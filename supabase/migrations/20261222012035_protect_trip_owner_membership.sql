create or replace function private.guard_trip_member_roles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  trip_owner uuid;
begin
  if tg_op = 'DELETE' then
    select t.owner_id into trip_owner
    from public.trips t
    where t.id = old.trip_id;

    if trip_owner is not null and old.user_id = trip_owner then
      raise exception 'The trip owner membership cannot be removed.';
    end if;
    return old;
  end if;

  select t.owner_id into trip_owner
  from public.trips t
  where t.id = new.trip_id;

  if trip_owner is null then
    raise exception 'Trip does not exist.';
  end if;

  if tg_op = 'UPDATE' and new.trip_id is distinct from old.trip_id then
    raise exception 'A trip membership cannot be moved to another trip.';
  end if;

  if new.user_id = trip_owner then
    new.role := 'owner';
  elsif new.role = 'owner' then
    raise exception 'Only the trip creator can hold the owner role.';
  end if;

  return new;
end;
$$;

revoke all on function private.guard_trip_member_roles() from public, anon, authenticated;

drop trigger if exists guard_trip_member_roles on public.trip_members;
create trigger guard_trip_member_roles
before insert or update or delete on public.trip_members
for each row execute function private.guard_trip_member_roles();
