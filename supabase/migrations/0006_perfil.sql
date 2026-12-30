create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  bio text not null default '' check (length(bio) <= 500),
  avatar_path text check (avatar_path is null or split_part(avatar_path, '/', 1) = id::text)
);
insert into profiles (id, name)
  select id, left(coalesce(nullif(trim(raw_user_meta_data ->> 'name'), ''), 'Anônimo'), 40) from auth.users;
alter table profiles enable row level security;
create policy ler on profiles for select using (id = auth.uid()
  or exists (select 1 from members m where m.user_id = profiles.id and is_member(m.campaign_id)));
create policy criar on profiles for insert with check (id = auth.uid());
create policy editar on profiles for update using (id = auth.uid()) with check (id = auth.uid());
grant select, insert, update on profiles to authenticated;

-- O nome do perfil vale em todas as mesas.
create function sync_member_name() returns trigger
language plpgsql security definer set search_path = public as
$$ begin update members set name = new.name where user_id = new.id; return new; end $$;
create trigger profiles_name after insert or update of name on profiles for each row execute function sync_member_name();

create or replace function set_member_name() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  new.name := coalesce((select p.name from profiles p where p.id = new.user_id),
    (select u.raw_user_meta_data ->> 'name' from auth.users u where u.id = new.user_id), 'Anônimo');
  return new;
end $$;
revoke execute on function sync_member_name(), set_member_name() from public, anon, authenticated;

-- Qualquer participante pode sair; o criador precisa excluir a sala.
create policy sair on members for delete using (user_id = auth.uid()
  and not exists (select 1 from campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatares', 'avatares', true, 1048576, array['image/jpeg', 'image/png', 'image/webp']);
create policy avatar_ler on storage.objects for select to authenticated using (
  bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatar_enviar on storage.objects for insert to authenticated with check (
  bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatar_apagar on storage.objects for delete to authenticated using (
  bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text);
