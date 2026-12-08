-- Importi nei testi delle notifiche all'italiana: 1.234,50 (il database scrive all'inglese).
create or replace function public.euro_it(x numeric)
returns text language sql immutable as $$
  select translate(to_char(round(x, 2), 'FM999,999,990.00'), ',.', '.,')
$$;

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
        'Spesi ' || public.euro_it(tot.uscite) || ' € in ' || tot.movimenti || ' movimenti'
          || case when tot.uscite_prec > 0 then
               case when tot.uscite <= tot.uscite_prec then ', ' || public.euro_it(tot.uscite_prec - tot.uscite) || ' € meno della settimana prima'
                    else ', ' || public.euro_it(tot.uscite - tot.uscite_prec) || ' € più della settimana prima' end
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
          then 'Avete messo da parte ' || public.euro_it(tot.entrate - tot.uscite) || ' €. Il riepilogo vi aspetta.'
          else 'Avete speso ' || public.euro_it(tot.uscite - tot.entrate) || ' € più di quanto è entrato. Guardate il riepilogo.' end,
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

revoke all on function public.genera_riepiloghi(text) from public, anon, authenticated;
