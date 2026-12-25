-- Additive only: keeps recipe_overrides.updated_at accurate on every save and
-- hardens set_updated_at() against search_path changes (Supabase security advisor).
-- No rows are modified by this migration.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists recipe_overrides_updated_at on public.recipe_overrides;
create trigger recipe_overrides_updated_at
  before update on public.recipe_overrides
  for each row execute function public.set_updated_at();
