"""Fixer in BuildOS group chats. Runs Hermes locally with lookup and draft tools.

BuildOS decides which tools a chat may use and runs every one of them; this
process holds no database key and exposes no shell, browser, memory or write
tool to the model. The propose_ tools only save drafts that a person approves in
BuildOS. A lost answer is simply expired by BuildOS, so there is no
disk state.
"""
import json
import logging
import multiprocessing
import os
import sys
import time
import urllib.error
import urllib.request

PATH = '/api/hermes/chat-worker'
ALLOWED = frozenset({
    'search_chat', 'list_jobs', 'list_schedule', 'list_tasks', 'list_daily_logs',
    'find_contact', 'list_leads', 'get_job_money', 'who_is_clocked_in',
    'search_email', 'search_quickbooks', 'list_job_costs', 'get_lead', 'list_estimates', 'list_documents',
    'list_follow_ups', 'follow_up_with', 'stop_following', 'post_update', 'skip_update',
    'propose_schedule_change', 'propose_new_schedule_item', 'propose_new_task',
    'propose_task_change', 'propose_daily_log', 'propose_lead_note',
})
TIME_LIMIT = 170


class LeaseEnded(Exception):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


def post(body):
    origin = os.environ['BUILDOS_URL'].rstrip('/')
    if not origin.startswith('https://'):
        raise RuntimeError('BUILDOS_URL must use HTTPS')
    request = urllib.request.Request(origin + PATH, json.dumps(body).encode(), {
        'Authorization': 'Bearer ' + os.environ['FIXER_CHAT_WORKER_KEY'],
        'Content-Type': 'application/json',
    })
    try:
        with urllib.request.build_opener(NoRedirect).open(request, timeout=65) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        if exc.code == 409:
            raise LeaseEnded('Request ended') from None
        # Never log upstream bodies: they can hold chat text.
        raise RuntimeError('BuildOS request failed (%s)' % exc.code) from None


def answer(job):
    # No plugins: they can add private search or context to any agent that loads them.
    os.environ['HERMES_SAFE_MODE'] = '1'
    # Hermes logs each question into the shared agent log. Chat text stays out of it.
    logging.disable(logging.WARNING)
    sys.path.insert(0, os.environ['HERMES_SOURCE'])
    from hermes_cli.config import load_config
    from hermes_cli.runtime_provider import resolve_runtime_provider
    from run_agent import AIAgent
    from tools.registry import registry

    tools = job['tools']
    names = {t['name'] for t in tools}
    if not names or not names <= ALLOWED:
        raise RuntimeError('Chat tool allowlist mismatch')

    def handler(name):
        def call(params, **_kwargs):
            return json.dumps(post({'action': 'tool', 'id': job['id'], 'lease': job['lease_token'],
                                    'name': name, 'params': dict(params)}))
        return call

    for schema in tools:
        registry.register(name=schema['name'], toolset='buildos_chat', schema=schema,
                          handler=handler(schema['name']), override=True)
    config = load_config()
    model_config = config.get('model', {})
    model = model_config.get('default') if isinstance(model_config, dict) else model_config
    if not model:
        raise RuntimeError('Hermes default model must be configured')
    runtime = resolve_runtime_provider(target_model=model)
    agent = AIAgent(model=model, **{k: runtime[k] for k in
                    ('provider', 'api_key', 'base_url', 'api_mode') if k in runtime},
                    enabled_toolsets=['buildos_chat'], max_iterations=16, quiet_mode=True,
                    skip_context_files=True, skip_memory=True,
                    session_id='buildos-chat-' + job['id'])
    # Chat text must not land in Hermes session history or learned memory, where
    # other Fixer conversations could search it.
    agent._persist_disabled = True
    agent._memory_nudge_interval = 0
    agent._skill_nudge_interval = 0
    # Fail closed: the model must see exactly these lookups and nothing else.
    actual = {t['function']['name'] for t in agent.tools}
    if actual != names:
        raise RuntimeError('Hermes tool isolation check failed: %s' % sorted(actual ^ names))
    result = agent.run_conversation(job['message'], conversation_history=[], system_message=job['system'])
    text = (result.get('final_response') or '').strip()
    if not result.get('completed') or not text:
        raise RuntimeError('Hermes did not finish')
    return text[:8000]


def run(job, channel):
    try:
        channel.send(('complete', answer(job)))
    except Exception as exc:
        # The type and our own messages only; never prompts or records.
        detail = str(exc) if type(exc) is RuntimeError else type(exc).__name__
        print('Chat answer failed: ' + detail[:300], flush=True)
        channel.send(('fail', ''))
    finally:
        channel.close()


def execute(job):
    parent, child = multiprocessing.Pipe(duplex=False)
    process = multiprocessing.get_context('spawn').Process(target=run, args=(job, child))
    process.start()
    child.close()
    action, text = 'fail', ''
    try:
        if parent.poll(TIME_LIMIT):
            action, text = parent.recv()
    except EOFError:
        pass
    finally:
        process.join(timeout=5)
        if process.is_alive():
            process.kill()
            process.join()
        parent.close()
    return action, text


def deliver(job, action, text):
    for attempt in range(4):
        try:
            post({'action': action, 'id': job['id'], 'lease': job['lease_token'], 'text': text})
            return
        except LeaseEnded:
            return
        except Exception:
            if attempt == 3:
                raise
            time.sleep(3)


def main():
    if len(os.environ.get('FIXER_CHAT_WORKER_KEY', '')) < 32:
        raise RuntimeError('A dedicated FIXER_CHAT_WORKER_KEY of at least 32 characters is required')
    while True:
        try:
            job = post({'action': 'claim'}).get('job')
            if job:
                action, text = execute(job)
                deliver(job, action, text)
                print('Chat request finished: ' + action, flush=True)
                continue
            time.sleep(3)
        except Exception:
            print('Chat worker temporarily unavailable; retrying', flush=True)
            time.sleep(15)


if __name__ == '__main__':
    main()
