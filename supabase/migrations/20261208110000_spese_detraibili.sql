-- Spese detraibili per il 730: ogni uscita può essere segnata con il tipo di detrazione.
alter table public.transactions add column if not exists detraibile text;
alter table public.transactions drop constraint if exists transactions_detraibile_check;
alter table public.transactions add constraint transactions_detraibile_check
  check (detraibile is null or detraibile in ('sanitaria', 'veterinaria', 'istruzione', 'sport_ragazzi', 'asilo_nido', 'altro'));
create index if not exists transactions_detraibile_idx on public.transactions (workspace_id, date) where detraibile is not null;
