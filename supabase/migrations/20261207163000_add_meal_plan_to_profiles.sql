-- Weekly meal plan, shared between the website and the phone app.
-- Shape: {"updatedAt": "<iso time>", "days": {"YYYY-MM-DD": "<recipe id>"}}
alter table public.profiles
  add column if not exists meal_plan jsonb;
