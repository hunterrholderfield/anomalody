// Keeps mixing and encoding off the app's main thread.
import { parentPort, workerData } from 'node:worker_threads';
import { runSession } from './session.js';
const ac = new AbortController();
parentPort.on('message', (m) => m === 'stop' && ac.abort());
runSession(workerData, (e) => parentPort.postMessage(e), ac.signal)
  .then((record) => parentPort.postMessage({ type: 'done', record }), (e) => parentPort.postMessage({ type: 'failed', stopped: ac.signal.aborted, message: e.message }))
  .finally(() => parentPort.close());
