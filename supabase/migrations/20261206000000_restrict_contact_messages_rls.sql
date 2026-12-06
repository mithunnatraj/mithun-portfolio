-- Harden contact_messages RLS: revoke anon/authenticated access and restrict insert policy to service_role
drop policy if exists "Allow insert from service role" on public.contact_messages;

revoke all on table public.contact_messages from anon, authenticated;

create policy "Allow insert from service role" on public.contact_messages
  for insert
  to service_role
  with check (true);
