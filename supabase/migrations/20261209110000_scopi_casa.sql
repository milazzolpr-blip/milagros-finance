-- Nuovi "chi siete" per il primo avvio (coppia, coinquilini); restano validi quelli di prima.
alter table public.workspaces drop constraint if exists workspaces_scopo_check;
alter table public.workspaces add constraint workspaces_scopo_check
  check (scopo = any (array['famiglia', 'coppia', 'coinquilini', 'business', 'gruppo', 'altro']::text[]));
