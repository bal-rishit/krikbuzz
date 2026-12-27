import test from 'node:test';
import assert from 'node:assert/strict';
import { consumeChatAllowance } from '../src/services/chat-service.js';
import { fallbackCommentary, moderateText, generateCommentary, classifyMatchQuestion } from '../src/services/openai.js';

test('chat permits five attempts per rolling ten seconds', () => {
  const user = `test-${Date.now()}`;
  for (let i = 0; i < 5; i += 1) assert.equal(consumeChatAllowance(user, 100000 + i), true);
  assert.equal(consumeChatAllowance(user, 100005), false);
  assert.equal(consumeChatAllowance(user, 110000), true);
});

test('question classifier only accepts known intent labels', async () => {
  const oldFetch = globalThis.fetch;
  const oldKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-key';
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: 'score' }] }] }) });
    assert.equal(await classifyMatchQuestion('How are they doing?'), 'score');
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: 'Score is 999' }] }] }) });
    assert.equal(await classifyMatchQuestion('unknown'), 'unsupported');
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});

test('commentary fallback uses the delivery facts', () => {
  assert.equal(fallbackCommentary({ batRuns: 0, extras: 1, extraType: 'wide', isWicket: false }), '1 run (wide).');
  assert.equal(fallbackCommentary({ batRuns: 0, extras: 0, extraType: 'none', isWicket: true, wicketType: 'bowled' }), 'Wicket — bowled.');
});

test('moderation handles flagged and unavailable provider responses', async () => {
  const oldFetch = globalThis.fetch;
  const oldKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-key';
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ results: [{ flagged: true }] }) });
    assert.equal(await moderateText('abusive message'), true);
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    await assert.rejects(moderateText('test'), /OPENAI_HTTP_503/);
    const ball = { batRuns: 4, extras: 0, extraType: 'none', isWicket: false };
    assert.equal(await generateCommentary(ball), '4 runs.');
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = oldKey;
  }
});
