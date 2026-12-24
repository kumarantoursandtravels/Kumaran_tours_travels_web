-- Pop-up poster: one poster shown over the website (offers, festival trips), edited in the admin
-- ("Pop-up poster" in the menu). One row. Run once in the Supabase SQL editor; running it again
-- changes nothing. No other table is touched. The website works before and after it: until the
-- row is switched on in the admin, nothing is shown.

create table if not exists public.popup_poster (
  id               smallint primary key default 1 check (id = 1),
  enabled          boolean not null default false,
  image_url        text check (image_url is null or char_length(image_url) between 1 and 2000),
  mobile_image_url text check (mobile_image_url is null or char_length(mobile_image_url) between 1 and 2000),
  image_alt        text not null default 'Special offer from Kumaran Elite Travels' check (char_length(image_alt) <= 200),
  link_url         text check (link_url is null or char_length(link_url) between 1 and 1000),
  show_on          text not null default 'home' check (show_on in ('home','all')),
  frequency        text not null default 'once_per_session' check (frequency in ('every_visit','once_per_session','once_per_day')),
  delay_seconds    integer not null default 2 check (delay_seconds between 0 and 30),
  -- Days in India. The end date is included.
  start_date       date,
  end_date         date,
  updated_at       timestamptz not null default now(),
  constraint popup_poster_image_when_on check (not enabled or image_url is not null),
  constraint popup_poster_dates check (start_date is null or end_date is null or end_date >= start_date)
);

drop trigger if exists popup_poster_updated_at on public.popup_poster;
create trigger popup_poster_updated_at before update on public.popup_poster
  for each row execute function public.set_updated_at();

-- Same rules as the other page settings: everyone may read (the public pages), only admins write.
alter table public.popup_poster enable row level security;
drop policy if exists "public read" on public.popup_poster;
create policy "public read" on public.popup_poster for select using (true);
drop policy if exists "admin write" on public.popup_poster;
create policy "admin write" on public.popup_poster for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Seed: switched off, so nothing on the website changes.
insert into public.popup_poster (id, enabled) values (1, false) on conflict (id) do nothing;
