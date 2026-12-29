-- Patrimonio netto: beni e debiti della casa, con il loro valore nel tempo.
create table if not exists public.patrimonio_voci (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  tipo text not null check (tipo in ('bene','debito')),
  nome text not null,
  categoria text not null default 'altro',
  dal date,                                   -- da quando c'è; null = da sempre
  variazione_mensile numeric(12,2) not null default 0, -- di quanto cambia da sola ogni mese
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists patrimonio_voci_workspace_idx on public.patrimonio_voci(workspace_id);
alter table public.patrimonio_voci enable row level security;
create policy patrimonio_voci_select on public.patrimonio_voci for select using (is_workspace_member(workspace_id));
create policy patrimonio_voci_insert on public.patrimonio_voci for insert with check (is_workspace_writer(workspace_id));
create policy patrimonio_voci_update on public.patrimonio_voci for update using (is_workspace_writer(workspace_id)) with check (is_workspace_writer(workspace_id));
create policy patrimonio_voci_delete on public.patrimonio_voci for delete using (is_workspace_writer(workspace_id));

-- La casa di un valore è quella della sua voce: i permessi passano da lì.
create table if not exists public.patrimonio_valori (
  id uuid primary key default gen_random_uuid(),
  voce_id uuid not null references public.patrimonio_voci(id) on delete cascade,
  data date not null default current_date,
  valore numeric(14,2) not null check (valore >= 0),
  created_at timestamptz not null default now(),
  unique (voce_id, data)
);
alter table public.patrimonio_valori enable row level security;
create policy patrimonio_valori_select on public.patrimonio_valori for select
  using (is_workspace_member((select v.workspace_id from public.patrimonio_voci v where v.id = voce_id)));
create policy patrimonio_valori_insert on public.patrimonio_valori for insert
  with check (is_workspace_writer((select v.workspace_id from public.patrimonio_voci v where v.id = voce_id)));
create policy patrimonio_valori_update on public.patrimonio_valori for update
  using (is_workspace_writer((select v.workspace_id from public.patrimonio_voci v where v.id = voce_id)))
  with check (is_workspace_writer((select v.workspace_id from public.patrimonio_voci v where v.id = voce_id)));
create policy patrimonio_valori_delete on public.patrimonio_valori for delete
  using (is_workspace_writer((select v.workspace_id from public.patrimonio_voci v where v.id = voce_id)));

-- In tempo reale sugli altri telefoni, come il resto.
alter table public.patrimonio_voci replica identity full;
alter table public.patrimonio_valori replica identity full;
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='patrimonio_voci') then
    alter publication supabase_realtime add table public.patrimonio_voci;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='patrimonio_valori') then
    alter publication supabase_realtime add table public.patrimonio_valori;
  end if;
end $$;
