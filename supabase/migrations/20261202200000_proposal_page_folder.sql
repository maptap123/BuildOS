-- A proposal page can link its own SharePoint/OneDrive folder (usually a subfolder of the
-- lead's job folder). Photos/videos are copied into the public bucket so customers can see
-- them; info documents are copied into the private lead-files bucket so Claude can read them.
alter table public.proposal_pages
  add column if not exists sharepoint_folder_url text,
  add column if not exists sharepoint_folder_path text,
  add column if not exists sharepoint_drive_item_id text;

alter table public.proposal_page_assets
  add column if not exists bucket text not null default 'proposal-assets',
  add column if not exists source_item_id text;   -- SharePoint item id, so re-importing skips what's already here

create unique index if not exists proposal_page_assets_source_idx
  on public.proposal_page_assets(page_id, source_item_id) where source_item_id is not null;
