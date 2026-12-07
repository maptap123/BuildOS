-- Every estimate gets its customer link token up front. Older estimates were created without
-- one, so "Send" marked them sent with no Client Link to share (Rosie Swanson-Hall, 2026-12-07).
-- A token on a draft is harmless: the customer page only opens for sent/answered estimates.
alter table public.estimates alter column public_token set default gen_random_uuid();
update public.estimates set public_token = gen_random_uuid() where public_token is null;
