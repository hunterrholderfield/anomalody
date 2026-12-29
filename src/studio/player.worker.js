// One musician thread: owns a synth, renders one movement at a time.
import { parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import { openStage, render } from '../music/render.js';
import { arrange } from '../music/arrange.js';

const stage = openStage(fs.readFileSync(workerData.bank));
parentPort.on('message', async ({ movement, brief }) => {
  try {
    const score = arrange(movement, brief);
    const { L, R } = render(score, movement.length, `${brief.seed}/${movement.index}`, await stage, (p) => parentPort.postMessage({ index: movement.index, progress: p }));
    parentPort.postMessage({ index: movement.index, L, R, anomalies: score.anomalies, bpm: score.bpm }, [L.buffer, R.buffer]);
  } catch (e) { parentPort.postMessage({ index: movement.index, error: e.message }); }
});
