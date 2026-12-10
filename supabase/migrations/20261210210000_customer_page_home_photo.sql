-- The office picks the Home photo (the background of the Client's Home screen) from the page's
-- own photos. Null means automatic: the first shown Proposal's first picture, else plain navy.
alter table public.customer_pages
  add column if not exists home_media_id uuid references public.customer_page_media(id) on delete set null;
