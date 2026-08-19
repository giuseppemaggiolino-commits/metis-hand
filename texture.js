const EPSILON = 1e-9;

const distance = (a, b) => Math.hypot(
  (a[0] || 0) - (b[0] || 0),
  (a[1] || 0) - (b[1] || 0),
  (a[2] || 0) - (b[2] || 0),
);

const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const deviation = values => {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(mean(values.map(value => (value - average) ** 2)));
};

export function computeTextureMetrics(samples, normalizePoint = sample => sample.norm || sample.local) {
  if (!Array.isArray(samples) || samples.length < 2) {
    return {
      schema: 'METIS_TEXTURE_PRIMITIVES_V1', sampleCount: samples?.length || 0,
      duration_ms: 0, samplingHz: 0, pathLength: 0, meanSpeed: 0,
      localContinuity: 1, localDiscontinuity: 0, granularity: 0,
      regularity: 0, periodicity: 0, raw: {dt_ms: [], stepDistance: [], speed: [], acceleration: []},
    };
  }

  const ordered = [...samples].sort((a, b) => a.t_ms - b.t_ms);
  const dt = [], steps = [], speed = [];
  for (let index = 1; index < ordered.length; index += 1) {
    const elapsed = Math.max(1, ordered[index].t_ms - ordered[index - 1].t_ms);
    const step = distance(normalizePoint(ordered[index]), normalizePoint(ordered[index - 1]));
    dt.push(elapsed);
    steps.push(step);
    speed.push(step / (elapsed / 1000));
  }
  const acceleration = speed.slice(1).map((value, index) => {
    const elapsedSeconds = Math.max(1, dt[index + 1]) / 1000;
    return (value - speed[index]) / elapsedSeconds;
  });
  const duration = Math.max(1, ordered.at(-1).t_ms - ordered[0].t_ms);
  const samplingHz = (ordered.length - 1) / (duration / 1000);
  const meanSpeed = mean(speed);
  const speedVariation = deviation(speed) / (meanSpeed + EPSILON);
  const localDiscontinuity = speedVariation / (1 + speedVariation);
  const resampledStep = meanSpeed / Math.max(samplingHz, EPSILON);
  const stepVariation = deviation(steps) / (mean(steps) + EPSILON);
  const granularity = resampledStep * (1 + stepVariation);
  const intervalVariation = deviation(dt) / (mean(dt) + EPSILON);
  const regularity = 1 / (1 + intervalVariation + speedVariation);
  const centered = speed.map(value => value - meanSpeed);
  let periodicity = 0;
  const energy = centered.reduce((sum, value) => sum + value * value, 0);
  if (energy > EPSILON && centered.length >= 4) {
    for (let lag = 1; lag <= Math.floor(centered.length / 2); lag += 1) {
      let correlation = 0;
      for (let index = lag; index < centered.length; index += 1) correlation += centered[index] * centered[index - lag];
      periodicity = Math.max(periodicity, correlation / energy);
    }
  }

  return {
    schema: 'METIS_TEXTURE_PRIMITIVES_V1', sampleCount: ordered.length,
    duration_ms: duration, samplingHz, pathLength: steps.reduce((sum, value) => sum + value, 0), meanSpeed,
    localContinuity: 1 - localDiscontinuity, localDiscontinuity, granularity,
    regularity, periodicity: Math.max(0, Math.min(1, periodicity)),
    raw: {dt_ms: dt, stepDistance: steps, speed, acceleration},
  };
}

export function compactEpisode(episode) {
  return {
    id: episode.id, startedAt: episode.startedAt, endedAt: episode.endedAt,
    duration_ms: episode.duration_ms, intensity: episode.intensity,
    sampleCount: episode.sampleCount, path: episode.path, texture: episode.texture,
    calibrationTestId: episode.calibrationTestId || null,
  };
}
