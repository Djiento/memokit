-- Advisors hardening: is_admin() is only needed by authenticated RLS policies.

revoke execute on function public.is_admin() from anon;
