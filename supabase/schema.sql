-- Run this once in the Supabase SQL editor.
-- It stores the forum in two private rows. The browser never talks to Supabase.
-- Leave Row Level Security on. Do not add a public read or write policy.

create table if not exists public.forum_state (
  id integer primary key,
  revision bigint not null default 0,
  doc jsonb not null,
  recovery_marker text not null default ''
);

create table if not exists public.auth_guard (
  id integer primary key,
  revision bigint not null default 0,
  doc jsonb not null
);

insert into public.forum_state (id, revision, doc, recovery_marker)
values (1, 0, '{}'::jsonb, '')
on conflict (id) do nothing;

insert into public.auth_guard (id, revision, doc)
values (1, 0, '{"login":[],"signup":{"count":0,"reset":0}}'::jsonb)
on conflict (id) do nothing;

alter table public.forum_state enable row level security;
alter table public.auth_guard enable row level security;

revoke all on table public.forum_state from public, anon, authenticated;
revoke all on table public.auth_guard from public, anon, authenticated;
grant select, insert, update on table public.forum_state to service_role;
grant select, insert, update on table public.auth_guard to service_role;

create or replace function public.forum_write(expected_revision bigint, next_doc jsonb, next_marker text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_rev bigint;
begin
  if next_doc is null or jsonb_typeof(next_doc) <> 'object' then
    raise exception 'document rejected';
  end if;
  if octet_length(next_doc::text) > 20000000 then
    raise exception 'document too large';
  end if;
  if next_marker is null or length(next_marker) > 128 then
    raise exception 'marker rejected';
  end if;

  select revision into current_rev from public.forum_state where id = 1 for update;
  if not found then
    begin
      insert into public.forum_state (id, revision, doc, recovery_marker)
      values (1, 1, next_doc, next_marker);
      return jsonb_build_object('ok', true, 'revision', 1);
    exception
      when unique_violation then
        return jsonb_build_object('ok', false, 'revision', 0);
    end;
  end if;

  if current_rev is distinct from expected_revision then
    return jsonb_build_object('ok', false, 'revision', current_rev);
  end if;

  update public.forum_state
    set revision = current_rev + 1,
        doc = next_doc,
        recovery_marker = next_marker
    where id = 1;
  return jsonb_build_object('ok', true, 'revision', current_rev + 1);
end;
$$;

create or replace function public.guard_write(expected_revision bigint, next_doc jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_rev bigint;
begin
  if next_doc is null or jsonb_typeof(next_doc) <> 'object' then
    raise exception 'document rejected';
  end if;
  if octet_length(next_doc::text) > 1000000 then
    raise exception 'document too large';
  end if;

  select revision into current_rev from public.auth_guard where id = 1 for update;
  if not found then
    begin
      insert into public.auth_guard (id, revision, doc)
      values (1, 1, next_doc);
      return jsonb_build_object('ok', true, 'revision', 1);
    exception
      when unique_violation then
        return jsonb_build_object('ok', false, 'revision', 0);
    end;
  end if;

  if current_rev is distinct from expected_revision then
    return jsonb_build_object('ok', false, 'revision', current_rev);
  end if;

  update public.auth_guard
    set revision = current_rev + 1,
        doc = next_doc
    where id = 1;
  return jsonb_build_object('ok', true, 'revision', current_rev + 1);
end;
$$;

revoke all on function public.forum_write(bigint, jsonb, text) from public, anon, authenticated;
revoke all on function public.guard_write(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.forum_write(bigint, jsonb, text) to service_role;
grant execute on function public.guard_write(bigint, jsonb) to service_role;
