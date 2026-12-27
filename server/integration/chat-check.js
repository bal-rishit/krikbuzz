// Run from server/ with an Atlas URI configured. All test records are removed afterward.
import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { Match } from '../src/models/match.js';
import { User } from '../src/models/user.js';
import { ChatMessage } from '../src/models/chat-message.js';
import { createAccessToken } from '../src/utils/auth.js';
import { createWebSocketHub } from '../src/realtime/hub.js';

const matchId = `chat-check-${Date.now()}`;
const originalFetch = globalThis.fetch;
let user;
let socket;
let server;
let hub;

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await Match.create({ matchId, teams: ['A', 'B'], status: 'live', innings: [{ number: 1, battingTeam: 'A', bowlingTeam: 'B' }] });
  user = await User.create({ email: `${matchId}@example.invalid`, name: 'Test fan', passwordHash: 'not-a-real-password', role: 'fan' });
  const token = createAccessToken(user);
  const app = createApp();
  server = http.createServer(app);
  hub = createWebSocketHub(server);
  app.locals.hub = hub;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  socket = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=${matchId}&since=0`);
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });

  const oldKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'mock-key';
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://api.openai.com/')) {
      const { input } = JSON.parse(options.body);
      return { ok: true, json: async () => ({ results: [{ flagged: input === 'blocked test message' }] }) };
    }
    return originalFetch(url, options);
  };
  const base = `http://127.0.0.1:${port}/api/matches/${matchId}/chat`;
  const post = (text) => originalFetch(base, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ text }) });
  const received = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Chat event timeout')), 5000);
    socket.on('message', (data) => { const event = JSON.parse(data); if (event.type === 'chat') { clearTimeout(timeout); resolve(event); } });
  });
  const first = await post('Hello fans');
  assert.equal(first.status, 201);
  assert.equal((await received).message.text, 'Hello fans');
  assert.equal((await post('blocked test message')).status, 422);
  for (let i = 0; i < 3; i += 1) assert.equal((await post(`Hello ${i}`)).status, 201);
  assert.equal((await post('one too many')).status, 429);
  const history = await (await originalFetch(base)).json();
  assert.equal(history.messages.length, 4);
  assert.equal(history.messages.some((message) => message.text === 'blocked test message'), false);
  console.log('PASS: persisted chat, websocket broadcast, moderation rejection and rate limiting');
  if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = oldKey;
} finally {
  globalThis.fetch = originalFetch;
  socket?.terminate();
  hub?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState) {
    await ChatMessage.deleteMany({ matchId });
    await Match.deleteMany({ matchId });
    if (user) await User.deleteOne({ _id: user._id });
    await mongoose.disconnect();
  }
}
