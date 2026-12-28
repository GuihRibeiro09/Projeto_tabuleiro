create type game_system as enum ('dnd2024', 'v5', 'h5', 'm20');

create table campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  system game_system not null,
  owner_id uuid not null default auth.uid() references auth.users,
  invite_code uuid not null default gen_random_uuid() unique
);
create table members (
  campaign_id uuid references campaigns on delete cascade,
  user_id uuid references auth.users on delete cascade,
  role text not null default 'player' check (role in ('gm', 'player')),
  primary key (campaign_id, user_id)
);
create table characters (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users,
  name text not null,
  sheet jsonb not null default '{}'  -- formato definido pelo módulo de cada sistema
);
create table messages (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references campaigns on delete cascade,
  user_id uuid not null default auth.uid() references auth.users,
  author text not null default 'Anônimo',
  body text,
  roll jsonb,
  created_at timestamptz not null default now()
);

create function is_member(c uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where campaign_id = c and user_id = auth.uid()) $$;

create function is_gm(c uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where campaign_id = c and user_id = auth.uid() and role = 'gm') $$;

create function add_gm() returns trigger
language plpgsql security definer set search_path = public as
$$ begin insert into members values (new.id, new.owner_id, 'gm'); return new; end $$;
create trigger campaigns_add_gm after insert on campaigns for each row execute function add_gm();

create function join_campaign(code uuid) returns uuid
language plpgsql security definer set search_path = public as
$$ declare c uuid;
begin
  if auth.uid() is null then raise exception 'login necessário'; end if;
  select id into c from campaigns where invite_code = code;
  if c is null then raise exception 'convite inválido'; end if;
  insert into members (campaign_id, user_id) values (c, auth.uid()) on conflict do nothing;
  return c;
end $$;

alter table campaigns enable row level security;
alter table members enable row level security;
alter table characters enable row level security;
alter table messages enable row level security;

create policy ler on campaigns for select using (owner_id = auth.uid() or is_member(id));
create policy criar on campaigns for insert with check (owner_id = auth.uid());
create policy editar on campaigns for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy ler on members for select using (is_member(campaign_id));
create policy ler on characters for select using (is_member(campaign_id) and (owner_id = auth.uid() or is_gm(campaign_id)));
create policy criar on characters for insert with check (owner_id = auth.uid() and is_member(campaign_id));
create policy editar on characters for update
  using (is_member(campaign_id) and (owner_id = auth.uid() or is_gm(campaign_id)))
  with check (is_member(campaign_id) and (owner_id = auth.uid() or is_gm(campaign_id)));
create policy ler on messages for select using (is_member(campaign_id));
create policy criar on messages for insert with check (user_id = auth.uid() and is_member(campaign_id));

alter publication supabase_realtime add table messages, characters;

grant select, insert, update on campaigns, characters to authenticated;
grant select on members to authenticated;
grant select, insert on messages to authenticated;
revoke execute on function add_gm() from public, anon, authenticated;
revoke execute on function is_member(uuid), is_gm(uuid), join_campaign(uuid) from public, anon;
grant execute on function is_member(uuid), is_gm(uuid), join_campaign(uuid) to authenticated;
