alter table public.leads
  add column if not exists sharepoint_folder_url text,
  add column if not exists sharepoint_folder_path text,
  add column if not exists sharepoint_drive_item_id text;

comment on column public.leads.sharepoint_folder_url is 'SharePoint/OneDrive folder for this lead; carried to the job on conversion.';
