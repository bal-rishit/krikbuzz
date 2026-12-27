// Runs against configured Atlas with temporary isolated records; removes them afterward.
import 'dotenv/config';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { createWebSocketHub } from '../src/realtime/hub.js';
import { Match } from '../src/models/match.js';
import { Ball } from '../src/models/ball.js';
import { User } from '../src/models/user.js';
import { createAccessToken } from '../src/utils/auth.js';

const id = `contracts-check-${Date.now()}`;
const clients = [];
const users = [];
let server;
let hub;
try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await Match.create({ matchId: id, teams: ['Test One', 'Test Two'], status: 'live', innings: [{ number: 1, battingTeam: 'Test One', bowlingTeam: 'Test Two' }] });
  for (const role of ['fan', 'admin']) users.push(await User.create({ email: `${role}-${id}@example.invalid`, name: role, passwordHash: 'test-only', role }));
  const app = createApp();
  server = http.createServer(app);
  hub = createWebSocketHub(server);
  app.locals.hub = hub;
  let sentAt = 0;
  app.locals.publishBall = (ball) => { sentAt = performance.now(); hub.broadcastBall(ball); };
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const endpoint = `${base}/api/matches/${id}`;
  const post = (path, body, user) => fetch(`${endpoint}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(user ? { authorization: `Bearer ${createAccessToken(user)}` } : {}) }, body: JSON.stringify(body) });
  assert.equal((await post('/simulate', {}, null)).status, 401);
  assert.equal((await post('/simulate', {}, users[0])).status, 403);
  const received = [];
  await Promise.all(Array.from({ length: 50 }, async () => {
    const socket = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws?matchId=${id}&since=0`);
    clients.push(socket);
    socket.on('message', (data) => { const event = JSON.parse(data); if (event.type === 'ball') received.push({ seq: event.seq, elapsed: performance.now() - sentAt }); });
    await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  }));
  const simulated = await post('/simulate', {}, users[1]);
  assert.equal(simulated.status, 201);
  const ball = (await simulated.json()).ball;
  const deadline = Date.now() + 3000;
  while (received.length < 50 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(received.length, 50);
  assert.ok(received.every((event) => event.seq === ball.seq && event.elapsed < 1000));
  const answer = await post('/ask', { question: 'What is the score?' });
  assert.equal(answer.status, 200);
  assert.match((await answer.json()).answer, /Test One are/);
  const refusal = await post('/ask', { question: 'What is the weather in the stadium?' });
  assert.match((await refusal.json()).answer, /cannot answer/i);
  const replay = new WebSocket(`ws://127.0.0.1:${server.address().port}/ws?matchId=${id}&since=0`);
  clients.push(replay);
  const replayed = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('replay timeout')), 5000);
    replay.on('message', (data) => { const event = JSON.parse(data); if (event.type === 'ball') { clearTimeout(timeout); resolve(event); } });
    replay.on('error', reject);
  });
  assert.equal(replayed.seq, ball.seq);
  console.log(`PASS: admin authorization, grounded answers, reconnect replay, 50 clients; slowest fan-out ${Math.round(Math.max(...received.map((event) => event.elapsed)))} ms`);
} finally {
  for (const client of clients) client.terminate();
  hub?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  if (mongoose.connection.readyState) {
    await Ball.deleteMany({ matchId: id });
    await Match.deleteMany({ matchId: id });
    if (users.length) await User.deleteMany({ _id: { $in: users.map((user) => user._id) } });
    await mongoose.disconnect();
  }
}
