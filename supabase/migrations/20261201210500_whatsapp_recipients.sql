create table if not exists public.whatsapp_recipients (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(btrim(name)) between 1 and 120),
    phone text not null unique check (phone ~ '^[0-9]{7,15}$'),
    chat_opened_at timestamptz,
    created_at timestamptz not null default now()
);

alter table public.whatsapp_recipients enable row level security;

revoke all on public.whatsapp_recipients from anon;
grant select, insert, update, delete on public.whatsapp_recipients to authenticated;

drop policy if exists "Admins can read WhatsApp recipients" on public.whatsapp_recipients;
create policy "Admins can read WhatsApp recipients"
    on public.whatsapp_recipients for select
    to authenticated
    using (public.is_admin());

drop policy if exists "Admins can add WhatsApp recipients" on public.whatsapp_recipients;
create policy "Admins can add WhatsApp recipients"
    on public.whatsapp_recipients for insert
    to authenticated
    with check (public.is_admin());

drop policy if exists "Admins can update WhatsApp recipients" on public.whatsapp_recipients;
create policy "Admins can update WhatsApp recipients"
    on public.whatsapp_recipients for update
    to authenticated
    using (public.is_admin())
    with check (public.is_admin());

drop policy if exists "Admins can delete WhatsApp recipients" on public.whatsapp_recipients;
create policy "Admins can delete WhatsApp recipients"
    on public.whatsapp_recipients for delete
    to authenticated
    using (public.is_admin());
