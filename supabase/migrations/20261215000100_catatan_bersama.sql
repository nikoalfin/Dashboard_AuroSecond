begin;

create table public.catatan_bersama (
  id smallint primary key check (id = 1),
  isi text not null default '',
  revisi integer not null default 1 check (revisi > 0)
);

insert into public.catatan_bersama (id) values (1);

create function public.naikkan_revisi_catatan_bersama()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.revisi := old.revisi + 1;
  return new;
end;
$$;

create trigger catatan_bersama_revisi
before update of isi on public.catatan_bersama
for each row execute function public.naikkan_revisi_catatan_bersama();

alter table public.catatan_bersama enable row level security;

revoke all on public.catatan_bersama from public, anon, authenticated;
grant select on public.catatan_bersama to anon, authenticated;
grant update (isi) on public.catatan_bersama to anon, authenticated;

create policy "Baca catatan bersama"
on public.catatan_bersama for select to anon, authenticated
using (id = 1);

create policy "Ubah catatan bersama"
on public.catatan_bersama for update to anon, authenticated
using (id = 1)
with check (id = 1);

commit;
