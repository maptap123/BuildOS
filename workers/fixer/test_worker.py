import json
import os
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import patch

import worker


class WorkerRecoveryTests(unittest.TestCase):
    def test_restart_records_clear_failure_without_reexecuting(self):
        with tempfile.TemporaryDirectory() as folder:
            journal = Path(folder) / 'current.json'
            state = {'job': {'id': 'request-a', 'lease_token': 'lease-a'}}
            worker.save(journal, state)
            with patch.object(worker, 'update') as update:
                worker.deliver(json.loads(journal.read_text()), journal)
            self.assertEqual(update.call_args.args[1], 'fail')
            self.assertIn('restarted', update.call_args.args[2])
            self.assertFalse(journal.exists())

    def test_lost_ack_preserves_answer_for_idempotent_delivery(self):
        with tempfile.TemporaryDirectory() as folder:
            journal = Path(folder) / 'current.json'
            state = {'job': {'id': 'request-a', 'lease_token': 'lease-a'},
                     'action': 'complete', 'text': 'Saved priced answer'}
            worker.save(journal, state)
            with patch.object(worker, 'update', side_effect=TimeoutError):
                with self.assertRaises(TimeoutError):
                    worker.deliver(state, journal)
            self.assertEqual(json.loads(journal.read_text())['text'], 'Saved priced answer')
            with patch.object(worker, 'update') as update:
                worker.deliver(json.loads(journal.read_text()), journal)
            self.assertEqual(update.call_args.args[1:], ('complete', 'Saved priced answer'))
            self.assertFalse(journal.exists())

    def test_expired_result_is_retained_privately_not_replayed(self):
        with tempfile.TemporaryDirectory() as folder:
            journal = Path(folder) / 'current.json'
            state = {'job': {'id': 'request-a'}, 'action': 'complete', 'text': 'Answer'}
            worker.save(journal, state)
            with patch.object(worker, 'update', side_effect=worker.LeaseEnded):
                worker.deliver(state, journal)
            self.assertFalse(journal.exists())
            self.assertEqual(json.loads((Path(folder) / 'unacknowledged-request-a.json').read_text())['text'], 'Answer')

    def run_fake_engine(self, unexpected_tool=False):
        events, handlers, config_calls, conversations = [], {}, [], []
        class Channel:
            def send(self, value): events.append(value)
            def close(self): pass
        class Registry:
            def register(self, **kwargs): handlers[kwargs['name']] = kwargs['handler']
        class Agent:
            def __init__(self, **kwargs):
                config_calls.append(kwargs)
                names = list(handlers) + (['terminal'] if unexpected_tool else [])
                self.tools = [{'function': {'name': name}} for name in names]
            def run_conversation(self, message, **kwargs):
                conversations.append((message, kwargs))
                handlers['add_estimate_lines']({'estimate_id': 'wrong-estimate', 'lines': [{'line_id': 'source-1'}]})
                return {'completed': True, 'final_response': 'Proposed lines saved for review'}
        modules = {
            'hermes_cli.config': types.SimpleNamespace(load_config=lambda: {'model': {'default': 'existing-model'}}),
            'hermes_cli.runtime_provider': types.SimpleNamespace(resolve_runtime_provider=lambda **_: {'provider': 'existing-provider', 'api_key': 'model-secret'}),
            'run_agent': types.SimpleNamespace(AIAgent=Agent),
            'tools.registry': types.SimpleNamespace(registry=Registry()),
        }
        job = {'id': 'request-a', 'lease_token': 'lease-a', 'estimate_id': 'estimate-a',
               'message': 'Price this', 'history': [{'role': 'user', 'content': 'Earlier scope'}],
               'estimate': {'title': 'My estimate'},
               'tools': [{'name': name} for name in ('find_comparable_estimates', 'find_line_pricing', 'add_estimate_lines')]}
        with patch.dict(os.environ, {'HERMES_SOURCE': '/mock/hermes'}), patch.dict('sys.modules', modules), patch.object(worker, 'post', return_value={'proposed': 1}) as post:
            worker.run_hermes(job, Channel())
        return events, config_calls, conversations, post

    def test_hermes_uses_existing_provider_and_request_bound_tools(self):
        events, calls, conversations, post = self.run_fake_engine()
        self.assertEqual(calls[0]['model'], 'existing-model')
        self.assertEqual(calls[0]['provider'], 'existing-provider')
        self.assertTrue(calls[0]['skip_memory'])
        self.assertTrue(calls[0]['skip_context_files'])
        self.assertEqual(post.call_args.args[1]['params']['estimate_id'], 'estimate-a')
        self.assertEqual(post.call_args.args[2], 'fixer.request-a.lease-a')
        self.assertNotIn('lease-a', json.dumps(conversations))
        self.assertNotIn('model-secret', json.dumps(conversations))
        self.assertEqual(events[-1]['action'], 'complete')

    def test_draft_request_uses_its_own_prompt_and_only_draft_tool(self):
        events, handlers, conversations = [], {}, []
        class Channel:
            def send(self, value): events.append(value)
            def close(self): pass
        class Registry:
            def register(self, **kwargs): handlers[kwargs['name']] = kwargs['handler']
        class Agent:
            def __init__(self, **kwargs):
                self.tools = [{'function': {'name': name}} for name in handlers]
            def run_conversation(self, message, **kwargs):
                conversations.append((message, kwargs))
                handlers['draft_proposal']({'pieces': [{'type': 'intro'}]})
                return {'completed': True, 'final_response': 'Draft laid out'}
        modules = {
            'hermes_cli.config': types.SimpleNamespace(load_config=lambda: {'model': {'default': 'existing-model'}}),
            'hermes_cli.runtime_provider': types.SimpleNamespace(resolve_runtime_provider=lambda **_: {'provider': 'existing-provider'}),
            'run_agent': types.SimpleNamespace(AIAgent=Agent),
            'tools.registry': types.SimpleNamespace(registry=Registry()),
        }
        job = {'id': 'request-d', 'lease_token': 'lease-d', 'estimate_id': 'estimate-a', 'kind': 'proposal_draft',
               'message': 'Primary bath, curbless shower', 'history': [], 'estimate': {'files': []},
               'system_message': 'Draft a Proposal', 'tools': [{'name': 'draft_proposal'}]}
        with patch.dict(os.environ, {'HERMES_SOURCE': '/mock/hermes'}), patch.dict('sys.modules', modules), patch.object(worker, 'post', return_value={'ok': True}) as post:
            worker.run_hermes(job, Channel())
        self.assertEqual(conversations[0][1]['system_message'], 'Draft a Proposal')
        self.assertEqual(post.call_args.args[1]['tool'], 'draft_proposal')
        self.assertNotIn('estimate_id', post.call_args.args[1]['params'])
        self.assertIn({'progress': 'Laying out the draft Proposal'}, events)
        self.assertEqual(events[-1]['action'], 'complete')

    def test_draft_failure_talks_about_the_draft_not_estimate_lines(self):
        events = []
        class Channel:
            def send(self, value): events.append(value)
            def close(self): pass
        job = {'id': 'request-d', 'lease_token': 'lease-d', 'kind': 'proposal_draft'}
        with patch.dict(os.environ, {}, clear=True):
            worker.run_hermes(job, Channel())
        self.assertEqual(events[-1]['action'], 'fail')
        self.assertIn('draft', events[-1]['text'])
        self.assertNotIn('lines', events[-1]['text'])

    def test_draft_restart_and_stop_talk_about_the_draft(self):
        draft = {'kind': 'proposal_draft'}
        for key in ('failed', 'stopped', 'restarted', 'progress'):
            self.assertNotIn('lines', worker.job_text(draft, key), key)
            self.assertNotIn('estimate', worker.job_text(draft, key).lower(), key)
        self.assertIn('proposed lines', worker.job_text({}, 'stopped'))
        with tempfile.TemporaryDirectory() as folder:
            journal = Path(folder) / 'current.json'
            state = {'job': {'id': 'request-d', 'lease_token': 'lease-d', 'kind': 'proposal_draft'}}
            worker.save(journal, state)
            with patch.object(worker, 'update') as update:
                worker.deliver(json.loads(journal.read_text()), journal)
            self.assertIn('restarted', update.call_args.args[2])
            self.assertNotIn('lines', update.call_args.args[2])

    def test_unexpected_runtime_tool_fails_closed(self):
        events, _, conversations, post = self.run_fake_engine(unexpected_tool=True)
        self.assertEqual(events[-1]['action'], 'fail')
        self.assertEqual(conversations, [])
        post.assert_not_called()


class ModelAndGatewayTests(unittest.TestCase):
    def test_falls_back_when_the_main_provider_is_a_gateway_plugin(self):
        config = {'model': {'provider': 'plugin-only', 'default': 'claude-x'},
                  'fallback_providers': [{'provider': 'openai-codex', 'model': 'gpt-x'}]}
        def resolve(target_model, requested=None):
            if requested == 'plugin-only':
                raise RuntimeError('Unknown provider')
            return {'provider': requested}
        model, runtime = worker.resolve_model(lambda: config, resolve)
        self.assertEqual((model, runtime['provider']), ('gpt-x', 'openai-codex'))

    def test_draft_goes_to_the_full_fixer_as_one_chat_turn(self):
        sent = []
        channel = types.SimpleNamespace(send=sent.append, close=lambda: None)
        class Response:
            def __enter__(self): return self
            def __exit__(self, *a): return False
            def __iter__(self):
                return iter([b': keepalive\n', b'\n',
                             b'data: ' + json.dumps({'choices': [{'delta': {'content': 'Laid out '}}]}).encode() + b'\n',
                             b'data: ' + json.dumps({'choices': [{'delta': {'content': 'Option 1.'}}]}).encode() + b'\n',
                             b'data: [DONE]\n'])
        captured = {}
        def urlopen(req, timeout):
            captured['url'] = req.full_url
            captured['body'] = json.loads(req.data)
            return Response()
        env = {'HERMES_API_URL': 'https://fixer.example', 'HERMES_API_KEY': 'k'}
        with patch.dict(os.environ, env), patch.object(worker.urllib.request, 'urlopen', urlopen):
            worker.run_gateway({'id': 'r', 'kind': 'proposal_draft', 'prompt': 'draft it'}, channel)
        self.assertEqual(captured['url'], 'https://fixer.example/v1/chat/completions')
        self.assertEqual(captured['body']['messages'], [{'role': 'user', 'content': 'draft it'}])
        self.assertEqual(sent[-1], {'action': 'complete', 'text': 'Laid out Option 1.'})


if __name__ == '__main__':
    unittest.main()
