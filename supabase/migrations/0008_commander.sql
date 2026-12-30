create table mtg_decks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  cards jsonb not null
);
alter table mtg_decks enable row level security;
create policy dono on mtg_decks for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create table mtg_players (
  campaign_id uuid not null,
  user_id uuid not null,
  life int not null default 40,
  poison int not null default 0,
  damage jsonb not null default '{}',  -- dano de comandante recebido, por oponente
  hand_count int not null default 0,
  library_count int not null default 0,
  primary key (campaign_id, user_id),
  foreign key (campaign_id, user_id) references members (campaign_id, user_id) on delete cascade
);
create table mtg_cards (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null,
  owner_id uuid not null,
  zone text not null check (zone in ('library', 'hand', 'battlefield', 'graveyard', 'exile', 'command')),
  pos double precision not null default 0,
  name text not null,
  image text not null check (image = '' or image like 'https://cards.scryfall.io/%'),
  back text check (back is null or back like 'https://cards.scryfall.io/%'),
  tokens jsonb not null default '[]',
  x real not null default 2,
  y real not null default 2,
  tapped boolean not null default false,
  flipped boolean not null default false,
  counters int not null default 0,
  casts int not null default 0,
  commander boolean not null default false,
  token boolean not null default false,
  foreign key (campaign_id, owner_id) references members (campaign_id, user_id) on delete cascade
);
create index on mtg_cards (campaign_id, owner_id, zone);
create table mtg_games (
  campaign_id uuid primary key references campaigns on delete cascade,
  turn int not null default 1,
  turn_user uuid
);

alter table mtg_players enable row level security;
alter table mtg_cards enable row level security;
alter table mtg_games enable row level security;
create policy ler on mtg_players for select using (is_member(campaign_id));
create policy dono on mtg_players for all using (user_id = auth.uid() and is_member(campaign_id))
  with check (user_id = auth.uid() and is_member(campaign_id));
-- Mão e grimório só existem para o próprio dono.
create policy ler on mtg_cards for select using (is_member(campaign_id)
  and (owner_id = auth.uid() or zone in ('battlefield', 'graveyard', 'exile', 'command')));
create policy criar on mtg_cards for insert with check (owner_id = auth.uid() and is_member(campaign_id));
create policy editar on mtg_cards for update using (owner_id = auth.uid() and is_member(campaign_id))
  with check (owner_id = auth.uid() and is_member(campaign_id));
create policy apagar on mtg_cards for delete using (owner_id = auth.uid() and is_member(campaign_id));
create policy mesa on mtg_games for all using (is_member(campaign_id)) with check (is_member(campaign_id));

-- Os oponentes veem apenas quantas cartas há na mão e no grimório.
create function mtg_count() returns trigger
language plpgsql security definer set search_path = public as
$$ declare c uuid := coalesce(new.campaign_id, old.campaign_id); u uuid := coalesce(new.owner_id, old.owner_id);
begin
  update mtg_players set
    hand_count = (select count(*) from mtg_cards where campaign_id = c and owner_id = u and zone = 'hand'),
    library_count = (select count(*) from mtg_cards where campaign_id = c and owner_id = u and zone = 'library')
  where campaign_id = c and user_id = u;
  return null;
end $$;
revoke execute on function mtg_count() from public, anon, authenticated;
create trigger mtg_cards_count after insert or update or delete on mtg_cards for each row execute function mtg_count();

grant select, insert, update, delete on mtg_decks, mtg_players, mtg_cards, mtg_games to authenticated;
