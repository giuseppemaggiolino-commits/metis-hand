import assert from 'node:assert/strict';
import { computeTextureMetrics, compactEpisode } from './texture.js';

const line = (hz, seconds = 1) => Array.from({ length: hz * seconds + 1 }, (_, index) => ({
  t_ms: index * (1000 / hz), norm: [index / (hz * seconds), 0, 0],
}));

const slow = computeTextureMetrics(line(20));
const fastSampling = computeTextureMetrics(line(100));
assert.ok(Math.abs(slow.meanSpeed - fastSampling.meanSpeed) < 1e-9, 'speed must not depend on sampling rate');
assert.ok(Math.abs(slow.pathLength - fastSampling.pathLength) < 1e-9, 'path length must not depend on sampling rate');
assert.ok(slow.localContinuity > 0.999 && fastSampling.localContinuity > 0.999, 'uniform motion is continuous');

const interrupted = computeTextureMetrics([
  { t_ms: 0, norm: [0, 0, 0] }, { t_ms: 100, norm: [0.01, 0, 0] },
  { t_ms: 200, norm: [0.8, 0, 0] }, { t_ms: 300, norm: [0.81, 0, 0] },
]);
assert.ok(interrupted.localDiscontinuity > slow.localDiscontinuity, 'a local jump increases discontinuity');
assert.equal(computeTextureMetrics([]).sampleCount, 0);
assert.equal(compactEpisode({ id: 'e', texture: { regularity: 1 } }).texture.regularity, 1);
console.log('texture metrics: ok');
