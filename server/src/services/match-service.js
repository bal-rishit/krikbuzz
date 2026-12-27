import { Ball } from '../models/ball.js';
import { Match } from '../models/match.js';
import { applyBall, isLegalDelivery, scorecard, inningsFinished, matchResult, teamAbbreviation } from '../engine/score.js';
import { resolveOver } from './prediction-service.js';
import mongoose from 'mongoose';

export async function ensureDemoMatch() {
  return Match.findOneAndUpdate(
    { matchId: 'demo' },
    {
      $setOnInsert: {
        matchId: 'demo',
        teams: ['Mumbai Meteors', 'Chennai Chargers'],
        status: 'live',
        currentInnings: 1,
        innings: [{ number: 1, battingTeam: 'Mumbai Meteors', bowlingTeam: 'Chennai Chargers' }],
        maxOvers: 20,
        nextSeq: 0
      }
    },
    { upsert: true, new: true }
  );
}

export function serializeBall(ball) {
  const source = ball.toObject ? ball.toObject() : ball;
  return {
    matchId: source.matchId,
    seq: source.seq,
    innings: source.innings,
    over: source.over,
    ballInOver: source.ballInOver,
    isLegal: source.isLegal,
    batRuns: source.batRuns,
    extras: source.extras,
    extraType: source.extraType,
    isWicket: source.isWicket,
    wicketType: source.wicketType,
    batter: source.batter,
    bowler: source.bowler,
    commentary: source.commentary,
    createdAt: source.createdAt
  };
}

export async function getMatchSnapshot(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return null;
  const current = match.innings.find((item) => item.number === match.currentInnings);
  return {
    id: match.matchId,
    teams: match.teams,
    status: match.status,
    currentInnings: match.currentInnings,
    score: scorecard(current),
    nextSeq: match.nextSeq,
    startSeq: match.startSeq ?? 1,
    endSeq: match.endSeq,
    innings: match.innings.map((item) => ({ ...item, score: scorecard(item) })),
    result: match.result,
    completedAt: match.completedAt
  };
}

export async function listMatches() {
  const matches = await Match.find({ $or: [{ matchId: 'demo' }, { status: 'complete' }] }).sort({ completedAt: -1 }).lean();
  const snapshots = await Promise.all(matches.map((match) => getMatchSnapshot(match.matchId)));
  return snapshots.sort((a, b) => (a.id === 'demo' ? -1 : b.id === 'demo' ? 1 : 0));
}

async function advanceMatch(matchId, session) {
  const match = await Match.findOne({ matchId }).session(session);
  if (!match) throw new Error('MATCH_NOT_FOUND');
  const current = match.innings.find((item) => item.number === match.currentInnings);
  const target = match.currentInnings === 2 ? match.innings[0].runs + 1 : null;
  if (!inningsFinished(current, match.maxOvers, target)) return;
  current.completed = true;
  if (match.currentInnings === 1) {
    match.currentInnings = 2;
    match.innings.push({ number: 2, battingTeam: match.teams[1], bowlingTeam: match.teams[0] });
    await match.save({ session });
    return;
  }
  const archiveId = `match-${match.startSeq ?? 1}-${match.nextSeq}`;
  await Match.updateOne({ matchId: archiveId }, { $setOnInsert: {
    matchId: archiveId, teams: match.teams, status: 'complete', currentInnings: 2,
    innings: match.innings.map((item) => item.toObject()), maxOvers: match.maxOvers,
    startSeq: match.startSeq ?? 1, endSeq: match.nextSeq, nextSeq: match.nextSeq,
    result: matchResult(match.innings), completedAt: new Date()
  } }, { upsert: true, session });
  match.innings = [{ number: 1, battingTeam: match.teams[0], bowlingTeam: match.teams[1] }];
  match.currentInnings = 1;
  match.startSeq = match.nextSeq + 1;
  await match.save({ session });
}

export async function recordBall(matchId, input) {
  const session = await mongoose.startSession();
  let ball;
  try {
    await session.withTransaction(async () => {
  await advanceMatch(matchId, session);
  const match = await Match.findOneAndUpdate({ matchId }, { $inc: { revision: 1, nextSeq: 1 } }, { new: true, session });
  if (!match) throw new Error('MATCH_NOT_FOUND');
  if (match.status !== 'live') throw new Error('MATCH_NOT_LIVE');

  const inningsIndex = match.innings.findIndex((item) => item.number === match.currentInnings);
  const currentInnings = match.innings[inningsIndex];
  const extraType = input.extraType ?? 'none';
  const isLegal = input.isLegal ?? isLegalDelivery(extraType);
  [ball] = await Ball.create([{
    matchId,
    seq: match.nextSeq,
    innings: match.currentInnings,
    over: Math.floor(currentInnings.legalBalls / 6),
    ballInOver: (currentInnings.legalBalls % 6) + 1,
    isLegal,
    batRuns: input.batRuns ?? 0,
    extras: input.extras ?? 0,
    extraType,
    isWicket: input.isWicket ?? false,
    wicketType: input.wicketType ?? null,
    batter: input.batter ?? `${teamAbbreviation(currentInnings.battingTeam)} batter ${currentInnings.wickets + 1}`,
    bowler: input.bowler ?? `${teamAbbreviation(currentInnings.bowlingTeam)} bowler ${(Math.floor(currentInnings.legalBalls / 6) % 5) + 1}`
  }], { session });

  const updatedInnings = applyBall(currentInnings.toObject(), ball);
  await Match.updateOne(
    { _id: match._id, 'innings.number': match.currentInnings },
    {
      $set: {
        'innings.$.runs': updatedInnings.runs,
        'innings.$.wickets': updatedInnings.wickets,
        'innings.$.legalBalls': updatedInnings.legalBalls
      }
    },
    { session }
  );

  if (ball.isLegal && updatedInnings.legalBalls % 6 === 0) {
    await resolveOver(matchId, match.currentInnings, ball.over, session);
  }

  await advanceMatch(matchId, session);
    });
  } finally {
    await session.endSession();
  }

  return ball;
}

export async function listBallsAfter(matchId, since) {
  if (matchId === 'demo') return Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 }).lean();
  const match = await Match.findOne({ matchId }).lean();
  if (!match) return [];
  if (match.status !== 'complete') return Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 }).lean();
  return Ball.find({ matchId: 'demo', seq: { $gt: since, $gte: match.startSeq, $lte: match.endSeq } }).sort({ seq: 1 }).lean();
}
