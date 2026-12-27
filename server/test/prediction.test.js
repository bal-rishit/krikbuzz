import test from 'node:test';
import assert from 'node:assert/strict';
import { bucketForRuns, pointsForPrediction } from '../src/services/prediction-service.js';

test('prediction buckets and scores follow the required rules', () => {
  assert.equal(bucketForRuns(0), '0-5');
  assert.equal(bucketForRuns(6), '6-10');
  assert.equal(bucketForRuns(11), '11+');
  assert.equal(pointsForPrediction('6-10', '6-10'), 10);
  assert.equal(pointsForPrediction('0-5', '6-10'), 3);
  assert.equal(pointsForPrediction('0-5', '11+'), 0);
});
