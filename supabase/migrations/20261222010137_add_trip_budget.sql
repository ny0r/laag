alter table public.trips add column budget_amount numeric(12,2) not null default 0 check (budget_amount >= 0);
