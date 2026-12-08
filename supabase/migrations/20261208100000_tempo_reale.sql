-- Aggiornamento in tempo reale tra i telefoni della casa (Supabase Realtime).
-- Le regole di accesso (RLS) valgono anche qui: ognuno riceve solo le modifiche che può vedere.
-- REPLICA IDENTITY FULL: anche le eliminazioni portano workspace_id, così si possono filtrare per casa.
do $$
declare t text;
begin
  foreach t in array array['transactions','scadenze','eventi_generici','entita_attivita','turni_assegnati',
                           'liste','liste_articoli','conti_deposito','deposito_movimenti','capitoli_spesa','notifications']
  loop
    execute format('alter table public.%I replica identity full', t);
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
