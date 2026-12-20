-- Chi deve cosa a chi: divisione delle spese tra i membri della casa.
-- Parte spenta: finché una casa non la attiva (riga in divisione_spese) nulla cambia.

-- Le regole: da quando si divide (lo storico precedente non crea debiti) e le quote di ciascuno.
create table if not exists public.divisione_spese (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  da date not null default current_date,
  quote jsonb not null default '{}'::jsonb,   -- { member_id: percentuale }; vuoto = in parti uguali
  updated_at timestamptz not null default now()
);
alter table public.divisione_spese enable row level security;
create policy divisione_select on public.divisione_spese for select using (is_workspace_member(workspace_id));
create policy divisione_insert on public.divisione_spese for insert with check (is_workspace_writer(workspace_id));
create policy divisione_update on public.divisione_spese for update using (is_workspace_writer(workspace_id));
create policy divisione_delete on public.divisione_spese for delete using (is_workspace_writer(workspace_id));

-- Una spesa "solo mia" non si divide.
alter table public.transactions add column if not exists personale boolean not null default false;

-- I pareggi: soldi dati da un membro all'altro per sistemare i conti.
create table if not exists public.pareggi (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  da_member_id uuid not null references public.workspace_members(id) on delete cascade,
  a_member_id uuid not null references public.workspace_members(id) on delete cascade,
  importo numeric(12,2) not null check (importo > 0),
  data date not null default current_date,
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (da_member_id <> a_member_id)
);
create index if not exists pareggi_workspace_idx on public.pareggi(workspace_id, data);
alter table public.pareggi enable row level security;
create policy pareggi_select on public.pareggi for select using (is_workspace_member(workspace_id));
create policy pareggi_insert on public.pareggi for insert with check (is_workspace_writer(workspace_id));
create policy pareggi_update on public.pareggi for update using (is_workspace_writer(workspace_id));
create policy pareggi_delete on public.pareggi for delete using (is_workspace_writer(workspace_id));

-- In tempo reale sugli altri telefoni, come il resto.
alter table public.pareggi replica identity full;
alter table public.divisione_spese replica identity full;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='pareggi') then
    alter publication supabase_realtime add table public.pareggi;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='divisione_spese') then
    alter publication supabase_realtime add table public.divisione_spese;
  end if;
end $$;
