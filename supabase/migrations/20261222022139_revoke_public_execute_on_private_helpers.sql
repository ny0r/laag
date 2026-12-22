revoke all on function private.is_trip_member(uuid) from public, anon;
revoke all on function private.can_edit_trip(uuid) from public, anon;
revoke all on function private.is_trip_owner(uuid) from public, anon;
revoke all on function private.shares_trip_with(uuid) from public, anon;

grant execute on function private.is_trip_member(uuid) to authenticated;
grant execute on function private.can_edit_trip(uuid) to authenticated;
grant execute on function private.is_trip_owner(uuid) to authenticated;
grant execute on function private.shares_trip_with(uuid) to authenticated;
