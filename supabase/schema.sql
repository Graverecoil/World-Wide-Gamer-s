-- Run this once in the Supabase SQL editor.
-- The forum is stored as one locked document so a post, a point change,
-- and a session update save together. The service role key is the only key
-- that can read or write it. Do not put that key in the browser.

create table if not exists forum_state (
  id int primary key check (id = 1),
  revision bigint not null,
  document jsonb not null,
  updated_at timestamptz not null default now()
);

alter table forum_state enable row level security;

create table if not exists rate_limits (
  bucket text primary key,
  hits int not null,
  window_start timestamptz not null
);

alter table rate_limits enable row level security;

create or replace function forum_write(expected_revision bigint, next_document jsonb)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  current_revision bigint;
begin
  if next_document is null or jsonb_typeof(next_document) <> 'object' then
    raise exception 'forum_invalid';
  end if;
  if octet_length(next_document::text) > 20000000 then
    raise exception 'forum_too_large';
  end if;

  select revision into current_revision from forum_state where id = 1 for update;

  if current_revision is null then
    if expected_revision <> 0 then
      raise exception 'forum_conflict';
    end if;
    insert into forum_state (id, revision, document) values (1, 1, next_document);
    return 1;
  end if;

  if current_revision is distinct from expected_revision then
    raise exception 'forum_conflict';
  end if;

  update forum_state
    set document = next_document,
        revision = current_revision + 1,
        updated_at = now()
    where id = 1;
  return current_revision + 1;
end;
$$;

create or replace function rate_limit_hit(bucket_key text, max_hits int, window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  existing rate_limits%rowtype;
begin
  if bucket_key is null or length(bucket_key) < 3 or length(bucket_key) > 160 then
    return false;
  end if;
  if max_hits < 1 or window_seconds < 1 then
    return false;
  end if;

  select * into existing from rate_limits where bucket = bucket_key for update;
  if not found then
    insert into rate_limits (bucket, hits, window_start) values (bucket_key, 1, now());
    return true;
  end if;

  if existing.window_start < now() - make_interval(secs => window_seconds) then
    update rate_limits set hits = 1, window_start = now() where bucket = bucket_key;
    return true;
  end if;

  if existing.hits >= max_hits then
    return false;
  end if;

  update rate_limits set hits = existing.hits + 1 where bucket = bucket_key;
  return true;
end;
$$;

revoke all on table forum_state from public, anon, authenticated;
revoke all on table rate_limits from public, anon, authenticated;
revoke all on function forum_write(bigint, jsonb) from public, anon, authenticated;
revoke all on function rate_limit_hit(text, int, int) from public, anon, authenticated;

grant select, insert, update on table forum_state to service_role;
grant select, insert, update on table rate_limits to service_role;
grant execute on function forum_write(bigint, jsonb) to service_role;
grant execute on function rate_limit_hit(text, int, int) to service_role;
