import { ensureDemoMatch, recordBall } from './match-service.js';

const outcomes = [0, 0, 1, 1, 1, 2, 2, 3, 4, 4, 6];

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

export function nextSimulatedDelivery() {
  const roll = Math.random();
  if (roll < 0.04) return { extras: 1, extraType: 'wide', isLegal: false };
  if (roll < 0.06) return { extras: 1, extraType: 'no-ball', isLegal: false };
  if (roll < 0.09) return { batRuns: 0, isWicket: true, wicketType: 'bowled' };
  return { batRuns: randomItem(outcomes) };
}

export async function startDemoSimulator(onBall) {
  await ensureDemoMatch();

  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const ball = await recordBall('demo', nextSimulatedDelivery());
      onBall(ball);
    } catch (error) {
      console.error('Demo simulator failed to record a ball:', error);
    } finally {
      running = false;
    }
  };

  await tick();
  return setInterval(tick, 3000);
}
