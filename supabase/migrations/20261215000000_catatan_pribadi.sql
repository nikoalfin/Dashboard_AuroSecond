begin;

create table public.catatan_pribadi (
  user_id uuid primary key references auth.users(id) on delete cascade,
  isi text not null default '',
  revisi integer not null default 1 check (revisi > 0)
);

alter table public.catatan_pribadi enable row level security;

revoke all on public.catatan_pribadi from public, anon, authenticated;
grant select, insert, update on public.catatan_pribadi to authenticated;

create policy "Baca catatan milik sendiri"
on public.catatan_pribadi for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Buat catatan milik sendiri"
on public.catatan_pribadi for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Ubah catatan milik sendiri"
on public.catatan_pribadi for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

commit;
