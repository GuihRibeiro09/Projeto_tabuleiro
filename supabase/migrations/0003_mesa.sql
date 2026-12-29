alter table images add unique (id, campaign_id);

create table scenes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns on delete cascade,
  name text not null,
  image_id uuid,
  cols int not null default 20 check (cols between 5 and 80),
  active boolean not null default false,
  fog boolean not null default false,
  revealed text[] not null default '{}',
  unique (id, campaign_id),
  foreign key (image_id, campaign_id) references images (id, campaign_id) on delete set null (image_id)
);
create unique index uma_cena_ativa on scenes (campaign_id) where active;

create table tokens (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns on delete cascade,
  scene_id uuid not null,
  image_id uuid,
  label text not null,
  color text not null default '#b3121f',
  x int not null default 0,
  y int not null default 0,
  size int not null default 1 check (size between 1 and 6),
  hidden boolean not null default false,
  foreign key (scene_id, campaign_id) references scenes (id, campaign_id) on delete cascade,
  foreign key (image_id, campaign_id) references images (id, campaign_id) on delete set null (image_id)
);

create table gm_state (
  campaign_id uuid primary key references campaigns on delete cascade,
  notes text not null default '',
  initiative jsonb not null default '{"list": [], "turn": 0}'
);

alter table scenes enable row level security;
alter table tokens enable row level security;
alter table gm_state enable row level security;

create policy narrador on scenes for all using (is_gm(campaign_id)) with check (is_gm(campaign_id));
create policy jogador on scenes for select using (active and is_member(campaign_id));
create policy narrador on tokens for all using (is_gm(campaign_id)) with check (is_gm(campaign_id));
create policy jogador on tokens for select using (not hidden and is_member(campaign_id) and exists (
  select 1 from scenes s where s.id = scene_id and s.active and (not s.fog or (x || ',' || y) = any (s.revealed))));
create policy narrador on gm_state for all using (is_gm(campaign_id)) with check (is_gm(campaign_id));

-- O jogador lê a imagem enquanto ela estiver em cena, sem precisar revelá-la na galeria.
create policy em_cena on images for select using (is_member(campaign_id) and (
  exists (select 1 from scenes s where s.image_id = images.id and s.active)
  or exists (select 1 from tokens t where t.image_id = images.id)));
create policy galeria_ler_cena on storage.objects for select to authenticated using (
  bucket_id = 'galeria' and exists (select 1 from public.images i where i.path = objects.name));

grant select, insert, update, delete on scenes, tokens, gm_state to authenticated;
