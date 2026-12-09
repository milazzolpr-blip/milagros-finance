-- App per qualunque famiglia: creazione guidata della casa (con categorie pronte) ed eliminazione dell'account.

-- ---------- Creazione della casa in un colpo solo ----------
-- Crea la casa, chi la crea come amministratore, le sezioni scelte e (se richiesto) le categorie di partenza.
create or replace function public.crea_casa(p_nome text, p_scopo text default 'famiglia', p_nome_utente text default null,
                                             p_moduli jsonb default null, p_categorie boolean default true, p_colore text default '#8b7cf6')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  ws uuid;
  email text;
begin
  if uid is null then raise exception 'Serve l''accesso'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'Il nome della casa è obbligatorio'; end if;
  select u.email into email from auth.users u where u.id = uid;

  insert into workspaces (nome, scopo, owner_user_id, moduli_attivi)
  values (trim(p_nome), coalesce(p_scopo, 'famiglia'), uid,
          coalesce(p_moduli, '{"finanza": true, "calendario": true, "scadenzePagamenti": true, "liste": true, "figli": false, "turni": false, "luoghi": false, "tasks": false}'::jsonb))
  returning id into ws;

  insert into workspace_members (workspace_id, user_id, user_email, display_name, role, colore, status)
  values (ws, uid, email, coalesce(nullif(trim(p_nome_utente), ''), split_part(email, '@', 1)), 'admin', coalesce(p_colore, '#8b7cf6'), 'active');

  if p_categorie then
    insert into category_mappings (workspace_id, macro_categoria, micro_categoria, color, is_standard)
    select ws, c.macro, c.micro, c.colore, c.fissa from (values
      ('Casa', 'Affitto o mutuo', '#7FA8FF', false), ('Casa', 'Luce', '#7FA8FF', false), ('Casa', 'Gas', '#7FA8FF', false),
      ('Casa', 'Acqua', '#7FA8FF', false), ('Casa', 'Internet e telefono', '#7FA8FF', false), ('Casa', 'Condominio', '#7FA8FF', false),
      ('Casa', 'Manutenzione e arredo', '#7FA8FF', false), ('Casa', 'Pulizia', '#7FA8FF', false),
      ('Spesa', 'Supermercato', '#5EE6B8', false), ('Spesa', 'Mercato', '#5EE6B8', false), ('Spesa', 'Panificio', '#5EE6B8', false),
      ('Trasporti', 'Carburante', '#FFC56B', false), ('Trasporti', 'Assicurazione auto', '#FFC56B', false), ('Trasporti', 'Bollo', '#FFC56B', false),
      ('Trasporti', 'Manutenzione auto', '#FFC56B', false), ('Trasporti', 'Parcheggi e pedaggi', '#FFC56B', false), ('Trasporti', 'Mezzi pubblici', '#FFC56B', false),
      ('Salute', 'Farmaci', '#FF6B86', false), ('Salute', 'Visite mediche', '#FF6B86', false), ('Salute', 'Analisi ed esami', '#FF6B86', false),
      ('Salute', 'Dentista', '#FF6B86', false), ('Salute', 'Ottico', '#FF6B86', false),
      ('Figli', 'Scuola', '#FF9F5C', false), ('Figli', 'Mensa scolastica', '#FF9F5C', false), ('Figli', 'Sport', '#FF9F5C', false),
      ('Figli', 'Abbigliamento bambini', '#FF9F5C', false), ('Figli', 'Giochi e libri', '#FF9F5C', false),
      ('Tempo libero', 'Ristoranti', '#C3A6FF', false), ('Tempo libero', 'Bar', '#C3A6FF', false), ('Tempo libero', 'Viaggi', '#C3A6FF', false),
      ('Tempo libero', 'Abbonamenti', '#C3A6FF', false), ('Tempo libero', 'Cinema ed eventi', '#C3A6FF', false),
      ('Personali', 'Abbigliamento', '#F28BE0', false), ('Personali', 'Cura della persona', '#F28BE0', false), ('Personali', 'Regali', '#F28BE0', false),
      ('Personali', 'Tecnologia', '#F28BE0', false),
      ('Animali', 'Cibo animali', '#9DB8FF', false), ('Animali', 'Veterinario', '#9DB8FF', false),
      ('Tasse', 'Tasse e imposte', '#A7A2D9', false),
      ('Entrate', 'Stipendio', '#5EE6B8', true), ('Entrate', 'Pensione', '#5EE6B8', true), ('Entrate', 'Assegno unico', '#5EE6B8', true),
      ('Entrate', 'Rimborsi', '#5EE6B8', false), ('Entrate', 'Vendite', '#5EE6B8', false), ('Entrate', 'Altre entrate', '#5EE6B8', false)
    ) as c(macro, micro, colore, fissa);
  end if;
  return ws;
end $$;
revoke all on function public.crea_casa(text, text, text, jsonb, boolean, text) from public, anon;
grant execute on function public.crea_casa(text, text, text, jsonb, boolean, text) to authenticated;

-- ---------- Eliminazione dell'account ----------
-- Chiamata solo dalla funzione "elimina-account" (service role), dopo aver verificato chi la chiede.
-- Case in cui si è l'unico membro: eliminate con tutto il contenuto.
-- Case condivise: si esce; se si era l'unico amministratore, lo diventa il membro più vecchio;
-- il nome resta sui movimenti passati, scollegato dall'account.
-- Restituisce gli id delle case eliminate (per togliere anche i loro file).
create or replace function public.elimina_dati_utente(uid uuid)
returns uuid[] language plpgsql security definer set search_path = public as $$
declare
  m record;
  erede uuid;
  eliminate uuid[] := '{}';
begin
  for m in select * from workspace_members where user_id = uid loop
    if not exists (select 1 from workspace_members x where x.workspace_id = m.workspace_id and x.user_id is not null and x.user_id <> uid and x.status = 'active') then
      delete from workspaces where id = m.workspace_id;
      eliminate := eliminate || m.workspace_id;
    else
      select x.user_id into erede from workspace_members x
       where x.workspace_id = m.workspace_id and x.user_id is not null and x.user_id <> uid and x.status = 'active'
       order by (x.role = 'admin') desc, x.created_at limit 1;
      if m.role = 'admin' and not exists (select 1 from workspace_members x where x.workspace_id = m.workspace_id and x.role = 'admin' and x.user_id <> uid and x.status = 'active') then
        update workspace_members set role = 'admin' where workspace_id = m.workspace_id and user_id = erede;
      end if;
      update workspaces set owner_user_id = erede where id = m.workspace_id and owner_user_id = uid;
      update workspace_members set user_id = null, user_email = null, status = 'removed' where id = m.id;
    end if;
  end loop;

  update transactions set created_by = null where created_by = uid;
  update liste set created_by = null where created_by = uid;
  update eventi_generici set created_by = null where created_by = uid;
  update tasks set created_by = null where created_by = uid;
  update scadenze set created_by = null where created_by = uid;
  update workspace_invites set created_by_user_id = null where created_by_user_id = uid;
  delete from notifications where recipient_user_id = uid;
  return eliminate;
end $$;
revoke all on function public.elimina_dati_utente(uuid) from public, anon, authenticated;
grant execute on function public.elimina_dati_utente(uuid) to service_role;
