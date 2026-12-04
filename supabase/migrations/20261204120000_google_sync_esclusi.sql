-- Eventi di Google Calendar tolti a mano dall'app: la sincronizzazione non li riporta più.
-- Volutamente senza chiavi esterne: con FK verso workspace_members e workspaces PostgREST la vedeva
-- come tabella ponte e rendeva ambiguo l'embed workspace_members → workspaces (l'app non caricava la casa).
create table if not exists public.google_sync_esclusi (
  workspace_id uuid not null,
  member_id uuid not null,
  google_event_id text not null,
  titolo text,
  data date,
  created_at timestamptz not null default now(),
  primary key (workspace_id, member_id, google_event_id)
);
alter table public.google_sync_esclusi enable row level security;
create policy esclusi_select on public.google_sync_esclusi for select using (is_workspace_member(workspace_id));
create policy esclusi_insert on public.google_sync_esclusi for insert with check (is_workspace_writer(workspace_id));
create policy esclusi_update on public.google_sync_esclusi for update using (is_workspace_writer(workspace_id));
create policy esclusi_delete on public.google_sync_esclusi for delete using (is_workspace_writer(workspace_id));
