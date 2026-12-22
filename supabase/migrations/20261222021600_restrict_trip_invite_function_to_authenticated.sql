-- Invitation acceptance requires an authenticated caller. The function itself
-- still validates auth.uid(), token format, expiry, and one-time use.
revoke all on function public.join_trip_with_invite(text) from public;
revoke all on function public.join_trip_with_invite(text) from anon;
grant execute on function public.join_trip_with_invite(text) to authenticated;
