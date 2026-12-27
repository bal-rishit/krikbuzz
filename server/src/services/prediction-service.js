import { Ball } from '../models/ball.js';
import { Match } from '../models/match.js';
import { Prediction } from '../models/prediction.js';
import mongoose from 'mongoose';

const buckets = ['0-5', '6-10', '11+'];

export function bucketForRuns(runs) {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function pointsForPrediction(predicted, actual) {
  const difference = Math.abs(buckets.indexOf(predicted) - buckets.indexOf(actual));
  if (difference === 0) return 10;
  if (difference === 1) return 3;
  return 0;
}

export async function createPrediction({ userId, matchId, innings, over, bucket }) {
  if (!buckets.includes(bucket)) throw new Error('INVALID_BUCKET');

  const session = await mongoose.startSession();
  let prediction;
  try {
    await session.withTransaction(async () => {
  const match = await Match.findOneAndUpdate({ matchId }, { $inc: { revision: 1 } }, { new: true, session }).lean();
  if (!match) throw new Error('MATCH_NOT_FOUND');
  const currentOver = Math.floor(match.innings.find((item) => item.number === match.currentInnings).legalBalls / 6);
  if (match.status !== 'live' || match.currentInnings !== innings || over < currentOver || over > currentOver + 1 || over >= match.maxOvers) {
    throw new Error('OVER_NOT_OPEN');
  }

  const overHasStarted = await Ball.exists({ matchId, innings, over, seq: { $gte: match.startSeq ?? 1 } }).session(session);
  if (overHasStarted) throw new Error('OVER_NOT_OPEN');

    [prediction] = await Prediction.create([{ userId, matchId, cycleStart: match.startSeq ?? 1, innings, over, bucket }], { session });
    });
    return prediction;
  } catch (error) {
    if (error?.code === 11000) throw new Error('DUPLICATE_PREDICTION');
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function resolveOver(matchId, innings, over, session = null) {
  const match = await Match.findOne({ matchId }).session(session).lean();
  const cycleStart = match.startSeq ?? 1;
  const deliveries = await Ball.find({ matchId, innings, over, seq: { $gte: cycleStart } }).session(session).lean();
  const runs = deliveries.reduce((total, ball) => total + ball.batRuns + ball.extras, 0);
  const actualBucket = bucketForRuns(runs);
  const unresolved = await Prediction.find({ matchId, cycleStart, innings, over, points: null }).session(session);

  for (const prediction of unresolved) {
    await Prediction.updateOne(
      { _id: prediction._id, points: null },
      { $set: { actualBucket, points: pointsForPrediction(prediction.bucket, actualBucket), resolvedAt: new Date() } },
      { session }
    );
  }
}

export async function leaderboardForMatch(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) throw new Error('MATCH_NOT_FOUND');
  return Prediction.aggregate([
    { $match: { matchId, cycleStart: match.startSeq ?? 1, points: { $ne: null } } },
    { $group: { _id: '$userId', points: { $sum: '$points' }, correct: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } } } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    { $project: { _id: 0, userId: '$_id', name: '$user.name', points: 1, correct: 1 } },
    { $sort: { points: -1, correct: -1, name: 1 } }
  ]);
}
