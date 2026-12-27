import test from 'node:test';
import assert from 'node:assert/strict';
import { applyBall, isLegalDelivery, scorecard, inningsFinished, matchResult, teamAbbreviation } from '../src/engine/score.js';

const newInnings = { runs: 0, wickets: 0, legalBalls: 0 };

test('team names produce the correct simulator abbreviations', () => {
  assert.equal(teamAbbreviation('Mumbai Meteors'), 'MM');
  assert.equal(teamAbbreviation('Chennai Chargers'), 'CC');
});

test('wides and no-balls do not advance the legal ball count', () => {
  assert.equal(isLegalDelivery('wide'), false);
  assert.equal(isLegalDelivery('no-ball'), false);
  assert.equal(isLegalDelivery('none'), true);
});

test('innings ends on 20 overs, all out, or a successful chase', () => {
  assert.equal(inningsFinished({ legalBalls: 119, wickets: 9, runs: 99 }, 20, 100), false);
  assert.equal(inningsFinished({ legalBalls: 120, wickets: 2, runs: 99 }, 20, 100), true);
  assert.equal(inningsFinished({ legalBalls: 50, wickets: 10, runs: 50 }, 20), true);
  assert.equal(inningsFinished({ legalBalls: 50, wickets: 2, runs: 100 }, 20, 100), true);
});

test('match results use wickets for a chase, runs for defending, and recognize ties', () => {
  const first = { runs: 100, battingTeam: 'First' };
  assert.equal(matchResult([first, { runs: 101, wickets: 4, battingTeam: 'Second' }]), 'Second won by 6 wickets');
  assert.equal(matchResult([first, { runs: 99, wickets: 10, battingTeam: 'Second' }]), 'First won by 1 run');
  assert.equal(matchResult([first, { runs: 100, wickets: 10, battingTeam: 'Second' }]), 'Match tied');
});

test('scorecard correctly derives score, overs, and run rate', () => {
  let innings = newInnings;
  for (let number = 0; number < 6; number += 1) {
    innings = applyBall(innings, { batRuns: 1, extras: 0, isLegal: true, isWicket: false });
  }
  innings = applyBall(innings, { batRuns: 0, extras: 1, isLegal: false, isWicket: false });

  assert.deepEqual(scorecard(innings), {
    runs: 7,
    wickets: 0,
    overs: '1.0',
    runRate: '7.00'
  });
});
