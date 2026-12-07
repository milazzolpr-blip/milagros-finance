-- I versamenti degli obiettivi di risparmio si possono correggere (importo, data, nota, tipo):
-- stessa regola di inserimento ed eliminazione, solo chi può scrivere nella casa.
drop policy if exists movimenti_update on public.deposito_movimenti;
create policy movimenti_update on public.deposito_movimenti
  for update
  using (is_workspace_writer((select conti_deposito.workspace_id from conti_deposito where conti_deposito.id = deposito_movimenti.conto_id)))
  with check (is_workspace_writer((select conti_deposito.workspace_id from conti_deposito where conti_deposito.id = deposito_movimenti.conto_id)));
