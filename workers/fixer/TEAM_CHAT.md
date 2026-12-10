# Fixer in team chat

`chat_worker.py` answers questions in BuildOS group chats. It runs on the Hermes
VPS as its own container, separate from the gateway and the estimate worker.

- BuildOS queues a job when a message mentions @Fixer, or (chats set to
  "Listens and helps") looks like a question. The worker polls
  `/api/hermes/chat-worker` every 3 seconds.
- Lookups are read-only (`src/lib/teamChat/fixerTools.ts`) and offered only when
  every chat member holds the permission. The worker holds no database key.
- Email (`search_email`) and live QuickBooks (`search_quickbooks`) work only
  when asked by name. Email searches the company mailboxes for one client or
  vendor taken from a BuildOS record; it can't browse a mailbox. Personal Gmail
  and text messages are not searched. Both are read-only.
- A new tool name must also be added to `ALLOWED` in `chat_worker.py`, and the
  worker updated **before** BuildOS offers it.
- Asked by name, Fixer can also draft schedule, to-do, daily log and lead note
  changes (`src/lib/teamChat/proposals.ts`). A draft is a card in the chat;
  BuildOS applies it only when a member with edit/create permission approves, and
  refuses if the record changed since drafting. Cards expire after 48 hours.
- Plugins, session history, learned memory and Hermes logging are off for these
  runs, so chat text does not reach other Fixer conversations.
- The general gateway reads chats only through `list_team_chats` /
  `read_team_chat`, which require the signed `chat_access` pass BuildOS adds to
  an in-app question. Text-message conversations have no pass.

## Reply updates (follow-ups)

Per chat (`follow_replies`, in chat settings). `src/lib/teamChat/followUps.ts`
runs inside the worker's claim request, about every 3 minutes per chat: a `scan`
job has Fixer note who new messages show the team is waiting on, and BuildOS
lists new company-mailbox senders. A match makes a `reply` job; Fixer writes one
line or skips it, and BuildOS posts it as a reply to the original message. Email
text is fetched for that job and not stored. A follow-up lasts 14 days from its
last mention. Only email is watched. If the worker is down, nothing is checked.

## Discord and the Hermes app

The `team-chats` Hermes plugin (`team-chats-plugin/` here, installed at
`/opt/data/plugins/team-chats`) adds `team_chat_search`. It answers only when
the gateway's own session variables show August's Discord account (their server
or a DM) or the Hermes desktop app. SMS, BuildOS, other users, cron, delegated
agents and other profiles are refused. It calls
`/api/hermes/team-chat-search`, which always reads as the one configured owner.

`team_chat_post` (2026-12-10), same identity check, posts an approved message as
Fixer into one of the owner's chats through `/api/hermes/team-chat-post`, on its
own key so the search key (also used by the scheduled Jason briefing) stays
read-only. Files must be under `/opt/data/cache`; each is uploaded straight to
the `documents` bucket with a signed upload URL, saved as a Document on the job
(folder "Sent by Fixer") and linked under the message. @names push-notify.

- Vercel (Production): `FIXER_OWNER_CHAT_KEY`, `FIXER_OWNER_CHAT_POST_KEY`,
  `FIXER_OWNER_USER_ID`.
- Plugin `settings.json` (mode 0600, owned by hermes): `url`, `key`, `post_key`,
  `discord_user_id`, `discord_server_id`.
- Add `team-chats` to `plugins.enabled` in `config.yaml`, then restart the
  `gateway-default` and `dashboard` services.
- Anyone signed in to the Hermes app can search, and post as Fixer in, the owner's chats, and an answer
  posted in a shared Discord channel is visible to whoever can see it.

## Deploy

Vercel (Production): `FIXER_CHAT_WORKER_KEY` (32+ random characters),
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (phone notifications).

VPS: script in `/opt/buildos-fixer-chat/chat_worker.py`; `worker.env` there
(mode 0600) sets `BUILDOS_URL` and `FIXER_CHAT_WORKER_KEY`.

```sh
IMAGE=$(docker inspect buildos-fixer-worker --format '{{.Image}}')
SITE=/opt/data/home/.local/share/uv/tools/hermes-agent/lib/python3.13/site-packages
docker run -d --name buildos-chat-worker --restart unless-stopped \
  --user 10000:10000 --cap-drop ALL --security-opt no-new-privileges \
  --env-file /opt/buildos-fixer-chat/worker.env \
  -e HERMES_SOURCE=$SITE -e HERMES_HOME=/opt/data -e HOME=/opt/data/home -e PYTHONUNBUFFERED=1 \
  -v /opt/buildos-fixer-chat:/opt/buildos-fixer-chat:ro \
  -v /docker/hermes-agent-dfbs/data:/opt/data \
  -w /opt/buildos-fixer-chat \
  --entrypoint /opt/data/home/.local/share/uv/tools/hermes-agent/bin/python \
  "$IMAGE" -B /opt/buildos-fixer-chat/chat_worker.py
```

After a Hermes upgrade, recheck the `SITE` path and that a test question still
answers: the worker refuses to run if the model would see any tool outside the
allowlist.
