import { ChatMessage } from '../models/chat-message.js';
import { Match } from '../models/match.js';
import { User } from '../models/user.js';
import { moderateText } from './openai.js';

const attempts = new Map();
const WINDOW_MS = 10000;
const LIMIT = 5;
let nextCleanup = 0;

export function consumeChatAllowance(userId, now = Date.now()) {
  if (now >= nextCleanup) {
    for (const [key, times] of attempts) {
      if (times.at(-1) <= now - WINDOW_MS) attempts.delete(key);
    }
    nextCleanup = now + WINDOW_MS;
  }
  const recent = (attempts.get(userId) ?? []).filter((time) => time > now - WINDOW_MS);
  if (recent.length >= LIMIT) return false;
  recent.push(now);
  attempts.set(userId, recent);
  return true;
}

export async function postChat({ matchId, userId, text }) {
  if (typeof text !== 'string' || !text.trim() || text.trim().length > 500) throw new Error('INVALID_CHAT');
  if (!consumeChatAllowance(userId)) throw new Error('RATE_LIMITED');
  const [match, user] = await Promise.all([Match.findOne({ matchId }).lean(), User.findById(userId).lean()]);
  if (!match || match.status !== 'live') throw new Error('MATCH_NOT_FOUND');
  if (!user) throw new Error('USER_NOT_FOUND');
  let flagged;
  try { flagged = await moderateText(text.trim()); } catch { throw new Error('MODERATION_UNAVAILABLE'); }
  if (flagged) throw new Error('CHAT_BLOCKED');
  const message = await ChatMessage.create({ matchId, cycleStart: match.startSeq ?? 1, userId, name: user.name, text: text.trim() });
  return serializeChat(message);
}

export function serializeChat(message) {
  return { id: String(message._id), matchId: message.matchId, cycleStart: message.cycleStart, userId: String(message.userId), name: message.name, text: message.text, createdAt: message.createdAt };
}

export async function listChat(matchId) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) throw new Error('MATCH_NOT_FOUND');
  const messages = await ChatMessage.find({ matchId, cycleStart: match.startSeq ?? 1 }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();
  return messages.reverse().map(serializeChat);
}
