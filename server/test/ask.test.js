import test from 'node:test';
import assert from 'node:assert/strict';
import { answerFromMatch } from '../src/services/ask-service.js';

const match = { status: 'live', currentInnings: 1, innings: [{ number: 1, battingTeam: 'Mumbai Meteors', runs: 42, wickets: 2, legalBalls: 24 }] };

test('answers use recorded score and refuse unsupported player statistics', () => {
  assert.equal(answerFromMatch('What is the score?', match, []), 'Mumbai Meteors are 42/2 after 4.0 overs.');
  assert.match(answerFromMatch('Who is the top scorer?', match, []), /no recorded batting scores/i);
  assert.equal(answerFromMatch('Who is the top scorer?', match, [{ innings: 1, batter: 'MM batter 1', batRuns: 4 }, { innings: 1, batter: 'MM batter 2', batRuns: 1 }]), 'The top scorer in innings 1 is MM batter 1 with 4 runs.');
  assert.match(answerFromMatch('How many runs did the batter score?', match, []), /cannot answer/i);
  assert.match(answerFromMatch('Who took the most wickets?', match, []), /cannot answer/i);
});

test('questions about a particular innings use that innings, not the current one', () => {
  const both = { status: 'live', currentInnings: 2, innings: [
    { number: 1, battingTeam: 'Mumbai Meteors', runs: 42, wickets: 7, legalBalls: 24 },
    { number: 2, battingTeam: 'Chennai Chargers', runs: 23, wickets: 2, legalBalls: 18 }
  ] };
  const balls = [
    { innings: 1, batter: 'MM batter 1', batRuns: 30, extras: 0 },
    { innings: 2, batter: 'CC batter 1', batRuns: 20, extras: 0 }
  ];
  assert.equal(answerFromMatch('How many wickets fell in the first innings?', both, balls), 'Mumbai Meteors lost 7 wickets in innings 1.');
  assert.equal(answerFromMatch('Who was the highest scorer in 1st innings?', both, balls), 'The top scorer in innings 1 is MM batter 1 with 30 runs.');
  assert.equal(answerFromMatch('Who is the highest scorer in innings 2?', both, balls), 'The top scorer in innings 2 is CC batter 1 with 20 runs.');
  assert.equal(answerFromMatch('wickets', both, balls), 'Chennai Chargers lost 2 wickets in innings 2.');
  assert.match(answerFromMatch('Score in the first innings and second innings?', both, balls), /cannot compare/i);
  assert.match(answerFromMatch('score in innings 3', both, balls), /not been recorded/i);
  assert.match(answerFromMatch('score in the second innings', match, balls), /not been recorded/i);
});

test('answers explain when results, targets, and deliveries are unavailable', () => {
  assert.match(answerFromMatch('Who won?', match, []), /still in progress/i);
  assert.match(answerFromMatch('What is the target?', match, []), /not available/i);
  assert.match(answerFromMatch('What happened on the last ball?', match, []), /no recorded deliveries/i);
});
