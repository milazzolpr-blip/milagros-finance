-- Notifiche push sul telefono, promemoria e riepiloghi generati dal server.
--
-- Come funziona:
-- 1. Ogni telefono che attiva le notifiche si iscrive (push_subscriptions).
-- 2. Ogni riga nuova in notifications fa partire (trigger + pg_net) la funzione "invia-push",
--    che la manda ai telefoni del destinatario.
-- 3. Le chiavi VAPID le genera la funzione stessa la prima volta e restano in push_config,
--    leggibile solo dal server. Il telefono riceve solo la chiave pubblica (push_chiave_pubblica()).
-- 4. pg_cron: ogni 15 minuti i promemoria (24h, 8h, 1h prima), ogni ora i riepiloghi
--    (lunedì alle 9 la settimana, il primo del mese alle 9 il mese chiuso, ora italiana).

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

-- ---------- Nuovo tipo di notifica: i riepiloghi ----------
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array[
  'budget_alert', 'new_transaction', 'new_category', 'category_modified', 'member_joined', 'member_left',
  'role_changed', 'recurring_generated', 'promemoria', 'richiesta_admin', 'attivita_workspace', 'riepilogo'
]::text[]));

-- ---------- Preferenze ----------
alter table public.profiles add column if not exists notif_promemoria boolean not null default true;
alter table public.profiles add column if not exists notif_riepiloghi boolean not null default true;

-- ---------- Telefoni iscritti ----------
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_sub_select on public.push_subscriptions;
drop policy if exists push_sub_insert on public.push_subscriptions;
drop policy if exists push_sub_update on public.push_subscriptions;
drop policy if exists push_sub_delete on public.push_subscriptions;
create policy push_sub_select on public.push_subscriptions for select using (user_id = auth.uid());
create policy push_sub_insert on public.push_subscriptions for insert with check (user_id = auth.uid());
create policy push_sub_update on public.push_subscriptions for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_sub_delete on public.push_subscriptions for delete using (user_id = auth.uid());

-- ---------- Chiavi (solo server) ----------
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);
alter table public.push_config enable row level security; -- nessuna policy: solo service role

create or replace function public.push_chiave_pubblica()
returns text language sql stable security definer set search_path = public as $$
  select public_key from public.push_config where id = 1
$$;
grant execute on function public.push_chiave_pubblica() to authenticated;

-- Segreto condiviso tra database e funzione di invio (nel Vault, cifrato).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'push_segreto') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_segreto', 'Segreto tra trigger e funzione invia-push');
  end if;
end $$;

create or replace function public.push_segreto()
returns text language sql stable security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'push_segreto'
$$;
revoke all on function public.push_segreto() from public, anon, authenticated;
grant execute on function public.push_segreto() to service_role;

-- ---------- Invio: ogni notifica nuova parte verso i telefoni ----------
create or replace function public.notifica_push_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.push_subscriptions where user_id = new.recipient_user_id) then
    perform net.http_post(
      url := 'https://piaytliuikehmowlnxdh.supabase.co/functions/v1/invia-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-fam-segreto', public.push_segreto()),
      body := jsonb_build_object('notification_id', new.id)
    );
  end if;
  return new;
end $$;

drop trigger if exists notifiche_push on public.notifications;
create trigger notifiche_push after insert on public.notifications
  for each row execute function public.notifica_push_trigger();

-- ---------- Promemoria dal server (anche ad app chiusa) ----------
-- Stessa logica di src/lib/checkUpcomingReminders.js: soglie 24h, 8h, 1h, una sola volta per soglia.
create or replace function public.genera_promemoria()
returns int language plpgsql security definer set search_path = public as $$
declare
  adesso timestamp := (now() at time zone 'Europe/Rome');
  inseriti int := 0;
begin
  with impegni as (
    select s.workspace_id, s.id, 'scadenza'::text as tipo, 'Scadenza: ' || s.titolo as titolo,
           (s.data_scadenza + time '09:00') as quando, '/app/scadenze'::text as dove
      from scadenze s where s.stato = 'da_pagare' and s.data_scadenza between adesso::date and (adesso + interval '2 days')::date
    union all
    select t.workspace_id, t.id, 'turno', 'Turno di lavoro', (t.data + coalesce(t.ora_inizio, time '09:00')), '/app/calendario'
      from turni_assegnati t where t.modalita is distinct from 'ferie' and t.data between adesso::date and (adesso + interval '2 days')::date
    union all
    select e.workspace_id, e.id, 'evento', e.titolo, (e.data + coalesce(e.ora_inizio, time '09:00')), '/app/calendario'
      from eventi_generici e where e.data between adesso::date and (adesso + interval '2 days')::date
    union all
    select a.workspace_id, a.id, 'figlio', a.titolo || coalesce(' (' || f.nome || ')', ''), (a.data + coalesce(a.ora, time '09:00')), '/app/attivita'
      from entita_attivita a left join entita_familiari f on f.id = a.entita_id
      where a.data between adesso::date and (adesso + interval '2 days')::date
  ),
  soglie as (
    select i.*, s.ore from impegni i
    cross join (values (24), (8), (1)) as s(ore)
    where i.quando > adesso and i.quando <= adesso + interval '25 hours'
      and extract(epoch from (i.quando - adesso)) / 3600 <= s.ore
  ),
  destinatari as (
    select so.*, m.user_id from soglie so
    join workspace_members m on m.workspace_id = so.workspace_id and m.status = 'active' and m.user_id is not null
    join profiles p on p.id = m.user_id and coalesce(p.notif_promemoria, true)
  ),
  nuovi as (
    insert into notifications (workspace_id, recipient_user_id, type, title, body, entity_type, entity_id, threshold_pct, navigate_to)
    select d.workspace_id, d.user_id, 'promemoria', d.titolo,
           case when d.ore >= 24 then 'Tra circa 24 ore' when d.ore >= 8 then 'Tra circa 8 ore' else 'Tra circa 1 ora' end,
           d.tipo, d.id, d.ore, d.dove
      from destinatari d
     where not exists (
       select 1 from notifications n
        where n.recipient_user_id = d.user_id and n.type = 'promemoria' and n.entity_id = d.id and n.threshold_pct = d.ore)
     -- una sola soglia per giro: la più vicina
       and d.ore = (select min(d2.ore) from destinatari d2 where d2.id = d.id and d2.user_id = d.user_id)
    returning 1
  )
  select count(*) into inseriti from nuovi;
  return inseriti;
end $$;

-- ---------- Riepiloghi ----------
create or replace function public.genera_riepiloghi(forza text default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  adesso timestamp := (now() at time zone 'Europe/Rome');
  oggi date := adesso::date;
  inseriti int := 0;
  n int;
  mesi text[] := array['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
  mese_prec date := date_trunc('month', oggi - interval '1 month')::date;
  chiave text;
begin
  -- Settimanale: il lunedì alle 9 (o se forzato), sulla settimana appena finita.
  if forza = 'settimana' or (forza is null and extract(isodow from adesso) = 1 and extract(hour from adesso) = 9) then
    chiave := 'settimana-' || to_char(oggi, 'YYYY-MM-DD');
    with tot as (
      select w.id as workspace_id,
        coalesce(sum(t.importo) filter (where t.tipo = 'uscita' and t.date between oggi - 7 and oggi - 1), 0) as uscite,
        coalesce(sum(t.importo) filter (where t.tipo = 'uscita' and t.date between oggi - 14 and oggi - 8), 0) as uscite_prec,
        count(t.*) filter (where t.date between oggi - 7 and oggi - 1) as movimenti
      from workspaces w left join transactions t on t.workspace_id = w.id and t.date between oggi - 14 and oggi - 1
      where coalesce((w.moduli_attivi->>'finanza')::boolean, true)
      group by w.id
    ),
    nuovi as (
      insert into notifications (workspace_id, recipient_user_id, type, title, body, period, navigate_to)
      select tot.workspace_id, m.user_id, 'riepilogo', 'La vostra settimana',
        'Spesi ' || to_char(tot.uscite, 'FM999G999G990D00') || ' € in ' || tot.movimenti || ' movimenti'
          || case when tot.uscite_prec > 0 then
               case when tot.uscite <= tot.uscite_prec then ', ' || to_char(tot.uscite_prec - tot.uscite, 'FM999G999G990D00') || ' € meno della settimana prima'
                    else ', ' || to_char(tot.uscite - tot.uscite_prec, 'FM999G999G990D00') || ' € più della settimana prima' end
             else '' end || '.',
        chiave, '/app/finanza'
      from tot
      join workspace_members m on m.workspace_id = tot.workspace_id and m.status = 'active' and m.user_id is not null
      join profiles p on p.id = m.user_id and coalesce(p.notif_riepiloghi, true)
      where tot.movimenti > 0
        and not exists (select 1 from notifications x where x.recipient_user_id = m.user_id and x.workspace_id = tot.workspace_id and x.type = 'riepilogo' and x.period = chiave)
      returning 1
    )
    select count(*) into n from nuovi;
    inseriti := inseriti + n;
  end if;

  -- Mensile: il primo del mese alle 9 (o se forzato), sul mese appena chiuso.
  if forza = 'mese' or (forza is null and extract(day from adesso) = 1 and extract(hour from adesso) = 9) then
    chiave := 'mese-' || to_char(mese_prec, 'YYYY-MM');
    with tot as (
      select t.workspace_id,
        coalesce(sum(t.importo) filter (where t.tipo = 'entrata'), 0) as entrate,
        coalesce(sum(t.importo) filter (where t.tipo = 'uscita'), 0) as uscite
      from transactions t
      where t.date >= mese_prec and t.date < (mese_prec + interval '1 month')::date
      group by t.workspace_id
    ),
    nuovi as (
      insert into notifications (workspace_id, recipient_user_id, type, title, body, period, navigate_to)
      select tot.workspace_id, m.user_id, 'riepilogo',
        initcap(mesi[extract(month from mese_prec)::int]) || ' è chiuso',
        case when tot.entrate - tot.uscite >= 0
          then 'Avete messo da parte ' || to_char(tot.entrate - tot.uscite, 'FM999G999G990D00') || ' €. Il riepilogo vi aspetta.'
          else 'Avete speso ' || to_char(tot.uscite - tot.entrate, 'FM999G999G990D00') || ' € più di quanto è entrato. Guardate il riepilogo.' end,
        chiave, '/app/finanza'
      from tot
      join workspace_members m on m.workspace_id = tot.workspace_id and m.status = 'active' and m.user_id is not null
      join profiles p on p.id = m.user_id and coalesce(p.notif_riepiloghi, true)
      where not exists (select 1 from notifications x where x.recipient_user_id = m.user_id and x.workspace_id = tot.workspace_id and x.type = 'riepilogo' and x.period = chiave)
      returning 1
    )
    select count(*) into n from nuovi;
    inseriti := inseriti + n;
  end if;
  return inseriti;
end $$;

revoke all on function public.genera_promemoria() from public, anon, authenticated;
revoke all on function public.genera_riepiloghi(text) from public, anon, authenticated;

-- ---------- Programmazione ----------
select cron.unschedule(jobid) from cron.job where jobname in ('fam-promemoria', 'fam-riepiloghi');
select cron.schedule('fam-promemoria', '*/15 * * * *', $$select public.genera_promemoria()$$);
select cron.schedule('fam-riepiloghi', '0 * * * *', $$select public.genera_riepiloghi()$$);
