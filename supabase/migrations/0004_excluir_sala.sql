-- Só quem criou a campanha pode excluí-la; o restante é apagado em cascata.
create policy apagar on campaigns for delete using (owner_id = auth.uid());
grant delete on campaigns to authenticated;
