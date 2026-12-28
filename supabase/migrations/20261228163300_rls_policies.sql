-- Row Level Security. Staff log in to the admin panel (role "authenticated");
-- what they can do depends on staff_profiles.role. The bot uses the service-role
-- key, which bypasses RLS. Anonymous users get no policies, so they see nothing.
-- Keep this matrix in sync with docs/schema.md section 4.

do $$
declare
  r record;
begin
  for r in
    select *
    from (values
      -- table                      read roles               write roles (insert/update)  owner may delete
      ('customers',               '{owner,sales,service}', '{owner,sales,service}',     false),
      ('customer_vehicles',       '{owner,sales,service}', '{owner,service}',           false),
      ('vehicle_service_records', '{owner,sales,service}', '{owner,service}',           false),

      ('leads',                   '{owner,sales}',         '{owner,sales}',             false),
      ('lead_activities',         '{owner,sales}',         '{owner,sales}',             false),
      ('test_rides',              '{owner,sales}',         '{owner,sales}',             false),
      ('sales',                   '{owner,sales}',         '{owner,sales}',             false),

      ('service_slots',           '{owner,sales,service}', '{owner,service}',           false),
      ('service_bookings',        '{owner,sales,service}', '{owner,service}',           false),
      ('parts_enquiries',         '{owner,sales,service}', '{owner,service}',           false),
      ('pickup_drop_requests',    '{owner,sales,service}', '{owner,service}',           false),
      ('service_reminders',       '{owner,sales,service}', '{owner,service}',           false),

      ('conversations',           '{owner,sales,service}', '{owner,sales,service}',     false),
      ('messages',                '{owner,sales,service}', '{owner,sales,service}',     false),

      ('bike_models',             '{owner,sales,service}', '{owner}',                   true),
      ('bike_variants',           '{owner,sales,service}', '{owner}',                   true),
      ('offers',                  '{owner,sales,service}', '{owner}',                   true),
      ('faqs',                    '{owner,sales,service}', '{owner}',                   true),
      ('service_schedule_rules',  '{owner,sales,service}', '{owner}',                   true),
      ('app_settings',            '{owner,sales,service}', '{owner}',                   true),
      ('service_slot_templates',  '{owner,sales,service}', '{owner}',                   true),
      ('showroom_holidays',       '{owner,sales,service}', '{owner}',                   true),

      -- Everyone can see staff names (for "assigned to"); only the owner manages staff.
      ('staff_profiles',          '{owner,sales,service}', '{owner}',                   false)
    ) as t (tbl, read_roles, write_roles, owner_can_delete)
  loop
    execute format('alter table public.%I enable row level security', r.tbl);

    execute format(
      'create policy %I on public.%I for select to authenticated
         using ((select public.has_any_role(%L::public.staff_role[])))',
      r.tbl || '_select', r.tbl, r.read_roles
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated
         with check ((select public.has_any_role(%L::public.staff_role[])))',
      r.tbl || '_insert', r.tbl, r.write_roles
    );
    execute format(
      'create policy %I on public.%I for update to authenticated
         using ((select public.has_any_role(%L::public.staff_role[])))
         with check ((select public.has_any_role(%L::public.staff_role[])))',
      r.tbl || '_update', r.tbl, r.write_roles, r.write_roles
    );

    -- Business records are soft-deleted; only settings/catalog rows can be removed.
    if r.owner_can_delete then
      execute format(
        'create policy %I on public.%I for delete to authenticated
           using ((select public.has_any_role(''{owner}''::public.staff_role[])))',
        r.tbl || '_delete', r.tbl
      );
    end if;
  end loop;
end;
$$;

-- Bot-only table: RLS on with no policies, so only the service role can use it.
alter table public.chat_sessions enable row level security;
