import { Router } from 'express';
import { listMatches, listBallsAfter, serializeBall, recordBall } from '../services/match-service.js';
import { createPrediction, leaderboardForMatch } from '../services/prediction-service.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { listChat, postChat } from '../services/chat-service.js';
import { answerMatchQuestion } from '../services/ask-service.js';
import { nextSimulatedDelivery } from '../services/simulator.js';

export const matchesRouter = Router();

matchesRouter.post('/:id/ask', async (request, response, next) => {
  const { question } = request.body ?? {};
  if (typeof question !== 'string' || !question.trim() || question.length > 500) return response.status(400).json({ error: 'Provide a question of 1–500 characters' });
  try { return response.json({ answer: await answerMatchQuestion(request.params.id, question) }); }
  catch (error) { if (error.message === 'MATCH_NOT_FOUND') return response.status(404).json({ error: 'Match not found' }); return next(error); }
});

matchesRouter.post('/:id/simulate', requireAuth, requireRole('admin'), async (request, response, next) => {
  try {
    const ball = await recordBall(request.params.id, nextSimulatedDelivery());
    request.app.locals.publishBall?.(ball);
    return response.status(201).json({ ball: serializeBall(ball) });
  } catch (error) {
    if (error.message === 'MATCH_NOT_FOUND') return response.status(404).json({ error: 'Match not found' });
    if (error.message === 'MATCH_NOT_LIVE') return response.status(409).json({ error: 'Match is not live' });
    return next(error);
  }
});

matchesRouter.get('/:id/chat', async (request, response, next) => {
  try { return response.json({ messages: await listChat(request.params.id) }); }
  catch (error) { if (error.message === 'MATCH_NOT_FOUND') return response.status(404).json({ error: 'Match not found' }); return next(error); }
});

matchesRouter.post('/:id/chat', requireAuth, async (request, response, next) => {
  try {
    const message = await postChat({ matchId: request.params.id, userId: request.auth.sub, text: request.body?.text });
    request.app.locals.hub?.broadcastEvent(request.params.id, { type: 'chat', message });
    return response.status(201).json({ message });
  } catch (error) {
    const errors = { INVALID_CHAT: [400, 'Enter a message of 1–500 characters'], RATE_LIMITED: [429, 'Too many messages; try again in a few seconds'], MATCH_NOT_FOUND: [404, 'Match not found'], USER_NOT_FOUND: [401, 'Account not found'], CHAT_BLOCKED: [422, 'Message blocked by moderation'], MODERATION_UNAVAILABLE: [503, 'Chat moderation is unavailable; please try again later'] };
    const mapped = errors[error.message];
    if (mapped) return response.status(mapped[0]).json({ error: mapped[1] });
    return next(error);
  }
});

matchesRouter.get('/', async (_request, response, next) => {
  try {
    return response.json(await listMatches());
  } catch (error) {
    return next(error);
  }
});

matchesRouter.get('/:id/balls', async (request, response, next) => {
  try {
    const since = Number(request.query.since ?? 0);
    if (!Number.isInteger(since) || since < 0) {
      return response.status(400).json({ error: 'since must be a non-negative integer' });
    }
    const balls = await listBallsAfter(request.params.id, since);
    return response.json({ balls: balls.map(serializeBall) });
  } catch (error) {
    return next(error);
  }
});

matchesRouter.post('/:id/predictions', requireAuth, async (request, response, next) => {
  try {
    const { innings, over, bucket } = request.body ?? {};
    if (!Number.isInteger(innings) || !Number.isInteger(over)) {
      return response.status(400).json({ error: 'innings and over must be integers' });
    }
    const prediction = await createPrediction({ userId: request.auth.sub, matchId: request.params.id, innings, over, bucket });
    return response.status(201).json({ prediction });
  } catch (error) {
    const errors = {
      INVALID_BUCKET: [400, 'bucket must be one of 0-5, 6-10, or 11+'],
      MATCH_NOT_FOUND: [404, 'Match not found'],
      OVER_NOT_OPEN: [409, 'Predictions are locked for this over'],
      DUPLICATE_PREDICTION: [409, 'You have already predicted this over']
    };
    const mapped = errors[error.message];
    if (mapped) return response.status(mapped[0]).json({ error: mapped[1] });
    return next(error);
  }
});

matchesRouter.get('/:id/leaderboard', async (request, response, next) => {
  try {
    return response.json({ leaderboard: await leaderboardForMatch(request.params.id) });
  } catch (error) {
    if (error.message === 'MATCH_NOT_FOUND') return response.status(404).json({ error: 'Match not found' });
    return next(error);
  }
});
