-- Run once in Supabase SQL Editor.
-- Allows platform admins to read company and membership records in the admin dashboard.
-- Does not expose service-role credentials or permit browser-side user creation.
drop policy if exists companies_platform_admin_read on public.companies;
create policy companies_platform_admin_read
on public.companies for select
to authenticated
using (public.is_platform_admin());

drop policy if exists memberships_platform_admin_read on public.company_memberships;
create policy memberships_platform_admin_read
on public.company_memberships for select
to authenticated
using (public.is_platform_admin());

-- The existing public.is_platform_admin() helper is used by admin.html
-- and should remain SECURITY DEFINER with a fixed search_path.
