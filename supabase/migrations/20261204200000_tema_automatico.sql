-- Tema "automatico": segue l'impostazione chiaro/scuro del telefono.
alter table public.profiles drop constraint if exists profiles_tema_check;
alter table public.profiles add constraint profiles_tema_check check (tema = any (array['scuro', 'chiaro', 'personalizzato', 'automatico']));
