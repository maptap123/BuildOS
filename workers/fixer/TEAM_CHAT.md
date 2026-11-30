# Fixer in team chat

`chat_worker.py` answers questions in BuildOS group chats. It runs on the Hermes
VPS as its own container, separate from the gateway and the estimate worker.

- BuildOS queues a job when a message mentions @Fixer, or (chats set to
  "Listens and helps") looks like a question. The worker polls
  `/api/hermes/chat-worker` every 3 seconds.
- Lookups are read-only (`src/lib/teamChat/fixerTools.ts`) and offered only when
  every chat member holds the permission. The worker holds no database key.
- Asked by name, Fixer can also draft schedule, to-do, daily log and lead note
  changes (`src/lib/teamChat/proposals.ts`). A draft is a card in the chat;
  BuildOS applies it only when a member with edit/create permission approves, and
  refuses if the record changed since drafting. Cards expire after 48 hours.
- Plugins, session history, learned memory and Hermes logging are off for these
  runs, so chat text does not reach other Fixer conversations.
- The general gateway reads chats only through `list_team_chats` /
  `read_team_chat`, which require the signed `chat_access` pass BuildOS adds to
  an in-app question. Text-message conversations have no pass.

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
