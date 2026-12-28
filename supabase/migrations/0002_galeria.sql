create table images (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns on delete cascade,
  title text not null,
  kind text not null check (kind in ('mapa', 'personagem')),
  path text not null unique,
  visible boolean not null default false,
  created_at timestamptz not null default now(),
  check (split_part(path, '/', 1) = campaign_id::text)
);
alter table images enable row level security;
create policy ler on images for select using (is_gm(campaign_id) or (visible and is_member(campaign_id)));
create policy criar on images for insert with check (is_gm(campaign_id));
create policy editar on images for update using (is_gm(campaign_id)) with check (is_gm(campaign_id));
create policy apagar on images for delete using (is_gm(campaign_id));
grant select, insert, update, delete on images to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('galeria', 'galeria', false, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

create policy galeria_ler on storage.objects for select to authenticated using (
  bucket_id = 'galeria' and (
    public.is_gm(((storage.foldername(objects.name))[1])::uuid)
    or exists (select 1 from public.images i where i.path = objects.name and i.visible and public.is_member(i.campaign_id))));
create policy galeria_enviar on storage.objects for insert to authenticated with check (
  bucket_id = 'galeria' and public.is_gm(((storage.foldername(name))[1])::uuid));
create policy galeria_apagar on storage.objects for delete to authenticated using (
  bucket_id = 'galeria' and public.is_gm(((storage.foldername(name))[1])::uuid));
