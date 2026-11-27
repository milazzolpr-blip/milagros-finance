-- Spese ricorrenti: collega ogni transazione generata alla sua ricorrenza e
-- impedisce a livello di database che la stessa occorrenza venga creata due volte
-- (es. due telefoni che aprono l'app nello stesso momento).
--
-- Le transazioni inserite a mano hanno recurring_id NULL: in Postgres i NULL sono
-- sempre distinti, quindi l'indice unico non le tocca.

alter table public.transactions
  add column if not exists recurring_id uuid
  references public.recurring_categories(id) on delete set null;

create unique index if not exists transactions_recurring_occurrence_uniq
  on public.transactions (recurring_id, date);
