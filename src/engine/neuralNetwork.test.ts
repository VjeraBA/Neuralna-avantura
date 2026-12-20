import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sigmoid,
  computeSingleNeuron,
  createNetwork,
  forwardPass,
  trainEpochs,
  evaluateNetwork,
  computeDecisionBoundary,
  DATASETS,
} from './neuralNetwork';

test('sigmoid maps 0 to 0.5 and stays within (0, 1)', () => {
  assert.equal(sigmoid(0), 0.5);
  assert.ok(sigmoid(10) > 0.999);
  assert.ok(sigmoid(-10) < 0.001);
});

test('computeSingleNeuron multiplies inputs by weights and adds bias', () => {
  const res = computeSingleNeuron([1, 1], [2, -2], 0);
  assert.equal(res.weightedSum, 0);
  assert.equal(res.activation, 0.5);

  const high = computeSingleNeuron([0.9, 0.1], [3, -2], 0);
  assert.ok(high.activation > 0.9);
});

test('createNetwork is deterministic for the same seed', () => {
  const a = createNetwork(2, 4, 1, 0.5, 123);
  const b = createNetwork(2, 4, 1, 0.5, 123);
  assert.deepEqual(a.weightsIH, b.weightsIH);
  assert.deepEqual(a.weightsHO, b.weightsHO);
});

test('forwardPass returns expected layer shapes and valid activation range', () => {
  const net = createNetwork(2, 3, 1, 0.6, 7);
  const out = forwardPass(net, [0.4, -0.5]);
  assert.equal(out.hidden.length, 3);
  assert.equal(out.outputs.length, 1);
  assert.ok(out.outputs[0] > 0 && out.outputs[0] < 1);
});

test('MLP converges on linearly separable fruit dataset', () => {
  const net = createNetwork(2, 3, 1, 0.9, 42);
  const before = evaluateNetwork(net, DATASETS.fruit.samples);
  const { network: trained, history } = trainEpochs(net, DATASETS.fruit.samples, 120);
  const after = evaluateNetwork(trained, DATASETS.fruit.samples);

  assert.equal(history.length, 120);
  assert.ok(after.loss < before.loss, `expected loss ${after.loss} < ${before.loss}`);
  assert.ok(after.accuracy >= 0.9, `expected accuracy >= 0.9, got ${after.accuracy}`);
});

test('MLP with hidden layer solves XOR-like robotics arena dataset', () => {
  const net = createNetwork(2, 5, 1, 1.2, 99);
  const { network: trained } = trainEpochs(net, DATASETS.zone.samples, 300);
  const evalRes = evaluateNetwork(trained, DATASETS.zone.samples);
  assert.ok(evalRes.accuracy >= 0.9, `expected XOR accuracy >= 0.9, got ${evalRes.accuracy}`);
});

test('computeDecisionBoundary returns square probability grid', () => {
  const net = createNetwork(2, 3, 1, 0.6, 11);
  const grid = computeDecisionBoundary(net, 12);
  assert.equal(grid.length, 12);
  assert.equal(grid[0].length, 12);
  for (const row of grid) {
    for (const val of row) {
      assert.ok(val >= 0 && val <= 1);
    }
  }
});
