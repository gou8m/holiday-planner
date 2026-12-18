-- HolidayWise schema. All user-owned tables are protected by Row Level Security
-- (auth.uid() = user_id). Holiday calendars/holidays are shared reference data:
-- readable by everyone signed in, writable only by the service role.

create extension if not exists "pgcrypto";

create type policy_type    as enum ('work','client','both','company','custom');
create type leave_status   as enum ('planned','pending','approved');
create type leave_type     as enum ('annual','optional','sick','unpaid','other');
create type holiday_category as enum ('national','state','regional','religious','optional','bank','company','custom','observance');
create type verification   as enum ('confirmed','estimated','awaiting','manual');
create type calendar_role  as enum ('work','client','company');

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);

create table user_work_locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  country char(2) not null,
  state text,
  city text
);
create table user_client_locations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  country char(2) not null,
  region text,
  label text,
  is_primary boolean not null default false
);
create unique index one_primary_client on user_client_locations(user_id) where is_primary;

-- Reference data (provider output). One calendar per country/region/year/provider.
create table holiday_calendars (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references profiles(id) on delete cascade,  -- null = shared provider calendar
  country char(2) not null,
  region text,
  calendar_type calendar_role not null default 'work',
  name text,
  year int not null check (year between 1970 and 2200),
  provider text,
  status text not null default 'ok',
  fetched_at timestamptz
);
create unique index holiday_calendars_unique on holiday_calendars (coalesce(owner_id, '00000000-0000-0000-0000-000000000000'), country, coalesce(region,''), year, coalesce(name,''));

create table holidays (
  id uuid primary key default gen_random_uuid(),
  calendar_id uuid not null references holiday_calendars(id) on delete cascade,
  name text not null,
  original_date date not null,
  observed_date date,                       -- kept separate from the statutory date
  category holiday_category not null,
  mandatory boolean not null default true,
  half_day boolean not null default false,
  regions text[],                            -- null = nationwide
  status text not null default 'public',
  verification verification not null default 'confirmed',
  source text not null,
  source_url text
);
create index holidays_calendar_date on holidays(calendar_id, coalesce(observed_date, original_date));

create table user_holiday_policies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references profiles(id) on delete cascade,
  policy_type policy_type not null default 'work',
  both_mode text not null default 'all' check (both_mode in ('all','selected')),
  include_optional boolean not null default false,
  weekends_consume_leave boolean not null default false,
  holidays_consume_leave boolean not null default false
);
create table user_policy_calendars (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references user_holiday_policies(id) on delete cascade,
  calendar_id uuid not null references holiday_calendars(id) on delete cascade,
  enabled boolean not null default true,
  unique (policy_id, calendar_id)
);
create table user_holiday_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  holiday_id uuid not null references holidays(id) on delete cascade,
  is_eligible boolean,
  custom_name text,
  observed_date date,
  half_day boolean,
  unique (user_id, holiday_id)
);

create table work_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6), -- 0 = Sunday
  is_working_day boolean not null,
  unique (user_id, weekday)
);
create table shutdown_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  name text not null,
  start_date date not null,
  end_date date not null,
  check (end_date >= start_date)
);

create table leave_balances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  year int not null,
  entitled_days numeric(5,1) not null default 0 check (entitled_days >= 0),
  carried_forward numeric(5,1) not null default 0 check (carried_forward >= 0),
  opening_used numeric(5,1) not null default 0 check (opening_used >= 0),
  optional_days numeric(5,1) not null default 0 check (optional_days >= 0),
  unique (user_id, year)
);  -- "used" is derived from leave_entries so it can never drift out of sync

create table leave_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  start_date date not null,
  end_date date not null,          -- inclusive
  leave_type leave_type not null default 'annual',
  status leave_status not null default 'planned',
  notes text,
  created_at timestamptz not null default now(),
  check (end_date >= start_date),
  unique (user_id, start_date, end_date, leave_type)  -- blocks exact duplicates
);
create index leave_entries_user_dates on leave_entries(user_id, start_date, end_date);

create table personal_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  title text not null,
  start_date date not null,
  end_date date not null,
  check (end_date >= start_date)
);
create table planning_preferences (
  user_id uuid primary key references profiles(id) on delete cascade,
  config jsonb not null default '{}'
);
create table saved_scenarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  scenario_name text not null,
  policy_configuration jsonb not null,
  created_at timestamptz not null default now()
);

-- Row Level Security -----------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['user_work_locations','user_client_locations','user_holiday_policies','user_holiday_overrides',
    'work_schedules','shutdown_periods','leave_balances','leave_entries','personal_events','planning_preferences','saved_scenarios']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "own rows" on %I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

alter table profiles enable row level security;
create policy "own profile" on profiles for all using (auth.uid() = id) with check (auth.uid() = id);

alter table user_policy_calendars enable row level security;
create policy "own policy calendars" on user_policy_calendars for all
  using (exists (select 1 from user_holiday_policies p where p.id = policy_id and p.user_id = auth.uid()))
  with check (exists (select 1 from user_holiday_policies p where p.id = policy_id and p.user_id = auth.uid()));

alter table holiday_calendars enable row level security;
create policy "read shared or own calendars" on holiday_calendars for select using (owner_id is null or owner_id = auth.uid());
create policy "write own calendars" on holiday_calendars for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

alter table holidays enable row level security;
create policy "read visible holidays" on holidays for select
  using (exists (select 1 from holiday_calendars c where c.id = calendar_id and (c.owner_id is null or c.owner_id = auth.uid())));
create policy "write own holidays" on holidays for all
  using (exists (select 1 from holiday_calendars c where c.id = calendar_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from holiday_calendars c where c.id = calendar_id and c.owner_id = auth.uid()));
