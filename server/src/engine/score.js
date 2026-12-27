export function oversFromLegalBalls(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function runRate(runs, legalBalls) {
  if (legalBalls === 0) return '0.00';
  return ((runs * 6) / legalBalls).toFixed(2);
}

export function isLegalDelivery(extraType) {
  return extraType !== 'wide' && extraType !== 'no-ball';
}

export function teamAbbreviation(team) {
  return team.trim().split(/\s+/).map((word) => word[0].toUpperCase()).join('');
}

export function applyBall(innings, ball) {
  const runs = ball.batRuns + ball.extras;
  return {
    ...innings,
    runs: innings.runs + runs,
    wickets: innings.wickets + (ball.isWicket ? 1 : 0),
    legalBalls: innings.legalBalls + (ball.isLegal ? 1 : 0)
  };
}

export function scorecard(innings) {
  return {
    runs: innings.runs,
    wickets: innings.wickets,
    overs: oversFromLegalBalls(innings.legalBalls),
    runRate: runRate(innings.runs, innings.legalBalls)
  };
}

export function inningsFinished(innings, maxOvers, target = null) {
  return innings.legalBalls >= maxOvers * 6 || innings.wickets >= 10 ||
    (target !== null && innings.runs >= target);
}

export function matchResult(innings) {
  const [first, second] = innings;
  if (second.runs > first.runs) {
    const wickets = 10 - second.wickets;
    return `${second.battingTeam} won by ${wickets} ${wickets === 1 ? 'wicket' : 'wickets'}`;
  }
  if (second.runs === first.runs) return 'Match tied';
  const runs = first.runs - second.runs;
  return `${first.battingTeam} won by ${runs} ${runs === 1 ? 'run' : 'runs'}`;
}
