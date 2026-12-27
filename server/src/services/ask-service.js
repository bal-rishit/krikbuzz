import { Match } from '../models/match.js';
import { listBallsAfter } from './match-service.js';
import { scorecard } from '../engine/score.js';
import { classifyMatchQuestion } from './openai.js';

const REFUSAL = 'I cannot answer that from the recorded match data. Try asking for the score, wickets, overs, run rate, target, last ball, or result.';
const INNINGS_REFERENCE = /\b(?:(first|second|third|one|two|three|\d+(?:st|nd|rd|th)?)\s+innings|innings\s+(?:number\s+)?(first|second|third|one|two|three|\d+(?:st|nd|rd|th)?))\b/g;

function inningsContext(question, match) {
  const query = question.trim().toLowerCase().replace(/[?!.]/g, '');
  const references = [...query.matchAll(INNINGS_REFERENCE)];
  const numbers = references.map((item) => {
    const label = item[1] || item[2];
    return ({ first: 1, one: 1, second: 2, two: 2, third: 3, three: 3 })[label] ?? Number.parseInt(label, 10);
  });
  if (new Set(numbers).size > 1) return { error: 'I cannot compare multiple innings in one question yet.' };
  const number = numbers[0] ?? match.currentInnings;
  const innings = match.innings.find((item) => item.number === number);
  if (!innings) return { error: `Innings ${number} has not been recorded for this match.` };
  const normalized = query.replace(INNINGS_REFERENCE, '').replace(/\b(?:in|during|of|for)\s+(?:the\s+)?$/, '').replace(/\s+/g, ' ').trim();
  return { innings, number, explicit: numbers.length > 0, query: normalized };
}

export function answerFromMatch(question, match, balls) {
  const context = inningsContext(question, match);
  if (context.error) return context.error;
  const { query, innings, number } = context;
  const score = scorecard(innings);
  if (/\b(top scorer|highest scorer|most runs|leading scorer)\b/.test(query)) {
    if (/\b(bowler|bowling|conceded|concede)\b/.test(query)) return 'I cannot answer that from the recorded match data.';
    const inningsBalls = balls.filter((ball) => ball.innings === number);
    if (!inningsBalls.length) return 'There are no recorded batting scores in this innings yet.';
    if (inningsBalls.some((ball) => !/ batter \d+$/.test(ball.batter))) return 'I cannot identify the top scorer because individual batter scores are not available for every delivery.';
    const scores = new Map();
    for (const ball of inningsBalls) scores.set(ball.batter, (scores.get(ball.batter) ?? 0) + ball.batRuns);
    const highest = Math.max(...scores.values());
    const leaders = [...scores].filter(([, runs]) => runs === highest).map(([name]) => name);
    return `The top ${leaders.length === 1 ? 'scorer in innings ' + number + ' is' : 'scorers in innings ' + number + ' are'} ${leaders.join(' and ')} with ${highest} ${highest === 1 ? 'run' : 'runs'}.`;
  }
  if (/\b(who won|winner|match result|who is the winner)\b/.test(query)) {
    return match.result || 'The match is still in progress, so there is no result yet.';
  }
  if (/\b(target|need to win|runs needed|runs to win)\b/.test(query)) {
    if (match.currentInnings !== 2) return 'The target is not available until the second innings starts.';
    if (context.explicit && number !== 2) return 'The target applies to the second innings, not the first innings.';
    const target = match.innings[0].runs + 1;
    return `${innings.battingTeam} ${match.status === 'complete' ? 'needed' : 'need'} ${Math.max(0, target - innings.runs)} more runs to reach the target of ${target}.`;
  }
  if (/\b(last ball|latest ball|last delivery|latest delivery)\b/.test(query)) {
    const last = balls.filter((ball) => ball.innings === number).at(-1);
    if (!last) return 'There are no recorded deliveries in this innings yet.';
    const runs = last.batRuns + last.extras;
    return `The last delivery yielded ${runs} ${runs === 1 ? 'run' : 'runs'}${last.isWicket ? ' and a wicket' : ''}.`;
  }
  if (/^(what('s| is) (the |current )?(run rate|runrate)|current run rate|run rate)$/.test(query)) return `${innings.battingTeam}'s run rate is ${score.runRate} runs per over.`;
  if (/^(how many wickets (fell|have fallen|are down|lost)|what('s| is) (the )?(wicket count|number of wickets)|wickets)$/.test(query)) return `${innings.battingTeam} lost ${score.wickets} ${score.wickets === 1 ? 'wicket' : 'wickets'} in innings ${number}.`;
  if (/^(how many overs (have been (bowled|played)|are complete)|what('s| is) (the )?(over count|number of overs)|overs)$/.test(query)) return `${innings.battingTeam} have faced ${score.overs} overs.`;
  if (/^(what('s| is) (the |current )?(score|total|total runs)|current score|score|total runs)$/.test(query)) return `${innings.battingTeam} are ${score.runs}/${score.wickets} after ${score.overs} overs.`;
  return REFUSAL;
}

export async function answerMatchQuestion(matchId, question) {
  const match = await Match.findOne({ matchId }).lean();
  if (!match) throw new Error('MATCH_NOT_FOUND');
  const balls = (await listBallsAfter(matchId, (match.startSeq ?? 1) - 1))
    .filter((ball) => match.endSeq == null || ball.seq <= match.endSeq);
  const direct = answerFromMatch(question, match, balls);
  if (direct !== REFUSAL) return direct;
  const canonical = {
    score: 'score', wickets: 'wickets', overs: 'overs', run_rate: 'run rate',
    target: 'target', last_ball: 'last ball', result: 'match result', top_scorer: 'top scorer'
  };
  const label = await classifyMatchQuestion(question);
  const context = inningsContext(question, match);
  if (context.error) return context.error;
  const qualifier = context.explicit ? ` in innings ${context.number}` : '';
  return canonical[label] ? answerFromMatch(canonical[label] + qualifier, match, balls) : REFUSAL;
}
