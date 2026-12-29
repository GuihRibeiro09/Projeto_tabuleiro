alter table members
  add column name text not null default 'Anônimo',
  add column can_chat boolean not null default true,
  add column can_sheets boolean not null default true,
  add column can_move boolean not null default true;

update members m set name = coalesce(u.raw_user_meta_data ->> 'name', 'Anônimo') from auth.users u where u.id = m.user_id;

create function set_member_name() returns trigger
language plpgsql security definer set search_path = public as
$$ begin
  new.name := coalesce((select u.raw_user_meta_data ->> 'name' from auth.users u where u.id = new.user_id), 'Anônimo');
  return new;
end $$;
revoke execute on function set_member_name() from public, anon, authenticated;
create trigger members_name before insert on members for each row execute function set_member_name();

-- Só o criador da sala altera ou remove participantes, e nunca a si mesmo.
create policy editar on members for update
  using (user_id <> auth.uid() and exists (select 1 from campaigns c where c.id = campaign_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));
create policy remover on members for delete
  using (user_id <> auth.uid() and exists (select 1 from campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));
grant update (role, can_chat, can_sheets, can_move), delete on members to authenticated;

drop policy criar on messages;
create policy criar on messages for insert with check (user_id = auth.uid() and exists (
  select 1 from members m where m.campaign_id = messages.campaign_id and m.user_id = auth.uid() and (m.role = 'gm' or m.can_chat)));

drop policy criar on characters;
create policy criar on characters for insert with check (owner_id = auth.uid() and exists (
  select 1 from members m where m.campaign_id = characters.campaign_id and m.user_id = auth.uid() and (m.role = 'gm' or m.can_sheets)));
drop policy editar on characters;
create policy editar on characters for update
  using (exists (select 1 from members m where m.campaign_id = characters.campaign_id and m.user_id = auth.uid()
    and (m.role = 'gm' or (m.can_sheets and characters.owner_id = auth.uid()))))
  with check (exists (select 1 from members m where m.campaign_id = characters.campaign_id and m.user_id = auth.uid()
    and (m.role = 'gm' or (m.can_sheets and characters.owner_id = auth.uid()))));

-- Dono do token: quem pode movê-lo além do narrador.
alter table tokens add column owner_id uuid,
  add foreign key (campaign_id, owner_id) references members (campaign_id, user_id) on delete set null (owner_id);
create policy dono on tokens for select using (owner_id = auth.uid() and not hidden and is_member(campaign_id)
  and exists (select 1 from scenes s where s.id = scene_id and s.active));

create function move_token(token uuid, new_x int, new_y int) returns void
language plpgsql security definer set search_path = public as
$$ begin
  update tokens t set x = new_x, y = new_y from scenes s, members m
  where t.id = token and t.owner_id = auth.uid() and not t.hidden
    and s.id = t.scene_id and s.active
    and m.campaign_id = t.campaign_id and m.user_id = auth.uid() and m.can_move
    and new_x >= 0 and new_x < s.cols and new_y >= 0 and new_y < 500
    and (not s.fog or (new_x || ',' || new_y) = any (s.revealed));
  if not found then raise exception 'Você não pode mover o token para aí.'; end if;
end $$;
revoke execute on function move_token(uuid, int, int) from public, anon;
grant execute on function move_token(uuid, int, int) to authenticated;
