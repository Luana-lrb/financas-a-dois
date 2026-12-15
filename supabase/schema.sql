-- Execute once on a NEW dedicated Supabase project. No financial data is included.
begin;
create table public.fd_families (
  id uuid primary key references auth.users(id),
  owner_email text not null,
  partner_email text not null default '',
  revision integer not null default 0 check (revision >= 0),
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  restored boolean not null default false,
  check (owner_email = lower(btrim(owner_email))),
  check (partner_email = lower(btrim(partner_email))),
  check (owner_email <> partner_email)
);
create table public.fd_memberships (
  email text primary key check (email = lower(btrim(email))),
  family_id uuid not null references public.fd_families(id) on delete cascade
);
alter table public.fd_families enable row level security;
alter table public.fd_memberships enable row level security;
revoke all on public.fd_families, public.fd_memberships from public, anon, authenticated;
grant select, insert, update, delete on public.fd_families, public.fd_memberships to service_role;
-- Only the trusted server can invoke these functions. No browser-facing policies.
create function public.fd_create_family(p_id uuid,p_email text,p_state jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  insert into public.fd_families(id,owner_email,state) values(p_id,p_email,p_state);
  insert into public.fd_memberships(email,family_id) values(p_email,p_id);
end; $$;
create function public.fd_add_partner(p_id uuid,p_owner_email text,p_partner_email text,p_revision integer) returns boolean
language plpgsql set search_path = '' as $$
begin
  update public.fd_families set partner_email=p_partner_email, revision=revision+1
    where id=p_id and owner_email=p_owner_email and partner_email='' and revision=p_revision;
  if not found then return false; end if;
  insert into public.fd_memberships(email,family_id) values(p_partner_email,p_id);
  return true;
end; $$;
revoke all on function public.fd_create_family(uuid,text,jsonb) from public,anon,authenticated;
revoke all on function public.fd_add_partner(uuid,text,text,integer) from public,anon,authenticated;
grant execute on function public.fd_create_family(uuid,text,jsonb) to service_role;
grant execute on function public.fd_add_partner(uuid,text,text,integer) to service_role;
commit;
