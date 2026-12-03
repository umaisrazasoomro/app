-- Run this AFTER your original database.sql in Supabase SQL Editor.
-- Uses the existing Mumu/Bubuuu auth accounts and messages table.

alter table public.messages
  add column if not exists message_type text not null default 'text',
  add column if not exists media_url text,
  add column if not exists reactions jsonb not null default '{}'::jsonb;

alter table public.messages drop constraint if exists messages_message_type_check;
alter table public.messages add constraint messages_message_type_check
  check (message_type in ('text','image','voice'));

-- Per-user "Clear chat for me" marker. It does not erase the other person's history.
create table if not exists public.chat_clears (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cleared_at timestamptz not null default now()
);
alter table public.chat_clears enable row level security;
drop policy if exists "Users can read own chat clear marker" on public.chat_clears;
create policy "Users can read own chat clear marker" on public.chat_clears
for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can set own chat clear marker" on public.chat_clears;
create policy "Users can set own chat clear marker" on public.chat_clears
for insert to authenticated with check (
  auth.uid() = user_id and lower(auth.jwt()->>'email') in ('mumu@example.com','bubuuu@example.com')
);
drop policy if exists "Users can update own chat clear marker" on public.chat_clears;
create policy "Users can update own chat clear marker" on public.chat_clears
for update to authenticated using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- Permit the two allowlisted users to add/remove reactions.
drop policy if exists "Two users can update reactions" on public.messages;
create policy "Two users can update reactions" on public.messages
for update to authenticated
using (lower(auth.jwt()->>'email') in ('mumu@example.com','bubuuu@example.com'))
with check (lower(auth.jwt()->>'email') in ('mumu@example.com','bubuuu@example.com'));

-- Permit either of the two users to delete messages when choosing Delete chat for both.
drop policy if exists "Two users can delete chat messages" on public.messages;
create policy "Two users can delete chat messages" on public.messages
for delete to authenticated
using (lower(auth.jwt()->>'email') in ('mumu@example.com','bubuuu@example.com'));

-- Private bucket for image and voice-note uploads.
insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-media', 'chat-media', false, 20971520)
on conflict (id) do update set public=false, file_size_limit=20971520;

drop policy if exists "Only the two chat users can read media" on storage.objects;
create policy "Only the two chat users can read media"
on storage.objects for select to authenticated
using (bucket_id='chat-media' and lower(auth.jwt()->>'email') in ('mumu@example.com','bubuuu@example.com'));

drop policy if exists "Only the two chat users can upload media" on storage.objects;
create policy "Only the two chat users can upload media"
on storage.objects for insert to authenticated
with check (bucket_id='chat-media' and lower(auth.jwt()->>'email') in ('mumu@example.com','bubuuu@example.com'));

drop policy if exists "Only the two chat users can delete media" on storage.objects;
create policy "Only the two chat users can delete media"
on storage.objects for delete to authenticated
using (bucket_id='chat-media' and lower(auth.jwt()->>'email') in ('mumu@example.com','bubuuu@example.com'));

-- Ensure realtime publication contains messages (ignore duplicate membership if already enabled).
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;
