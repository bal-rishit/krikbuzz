import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './db/connect.js';
import { createWebSocketHub } from './realtime/hub.js';
import { startDemoSimulator } from './services/simulator.js';
import { Prediction } from './models/prediction.js';
import { Ball } from './models/ball.js';
import { generateCommentary } from './services/openai.js';

const app = createApp();
const server = http.createServer(app);
const hub = createWebSocketHub(server);
app.locals.hub = hub;
let simulatorTimer;

function publishBall(ball) {
  hub.broadcastBall(ball);
  void generateCommentary(ball).then(async (commentary) => {
    const result = await Ball.updateOne({ _id: ball._id }, { $set: { commentary } });
    if (result.matchedCount) hub.broadcastEvent(ball.matchId, { type: 'commentary', seq: ball.seq, commentary });
  }).catch((error) => console.error('Could not save commentary:', error.message));
}
app.locals.publishBall = publishBall;

async function start() {
  await connectDatabase(env.mongoUri);
  await Prediction.createCollection();
  const indexes = await Prediction.collection.indexes();
  const oldIndex = indexes.find((index) => index.name === 'userId_1_matchId_1_innings_1_over_1');
  if (oldIndex) await Prediction.collection.dropIndex(oldIndex.name);
  await Prediction.createIndexes();
  simulatorTimer = await startDemoSimulator(publishBall);
  server.listen(env.port, () => {
    console.log(`Krikbuzz API listening on port ${env.port}`);
  });
}

async function shutdown(signal) {
  console.log(`${signal} received; closing Krikbuzz API.`);
  clearInterval(simulatorTimer);
  hub.close();
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

start().catch((error) => {
  console.error('Unable to start Krikbuzz API:', error);
  process.exit(1);
});
