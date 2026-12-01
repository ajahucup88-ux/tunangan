alter table public.announcement
    add column if not exists photo_path text;

insert into storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
values (
    'announcement-photos',
    'announcement-photos',
    true,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view announcement photos" on storage.objects;
create policy "Public can view announcement photos"
    on storage.objects for select
    to public
    using (bucket_id = 'announcement-photos');

drop policy if exists "Admins can upload announcement photos" on storage.objects;
create policy "Admins can upload announcement photos"
    on storage.objects for insert
    to authenticated
    with check (
        bucket_id = 'announcement-photos'
        and name like 'announcement/%'
        and public.is_admin()
    );

drop policy if exists "Admins can update announcement photos" on storage.objects;
create policy "Admins can update announcement photos"
    on storage.objects for update
    to authenticated
    using (
        bucket_id = 'announcement-photos'
        and name like 'announcement/%'
        and public.is_admin()
    )
    with check (
        bucket_id = 'announcement-photos'
        and name like 'announcement/%'
        and public.is_admin()
    );

drop policy if exists "Admins can delete announcement photos" on storage.objects;
create policy "Admins can delete announcement photos"
    on storage.objects for delete
    to authenticated
    using (
        bucket_id = 'announcement-photos'
        and name like 'announcement/%'
        and public.is_admin()
    );
