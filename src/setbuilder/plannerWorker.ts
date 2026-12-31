import { sequencePlan, type PlanRequest, type PlanResult } from './sequencePlan.ts';
import { workerSource } from './workerSource.ts';

// Keep short plans synchronous. Some clients disable blob workers through CSP.
export const workerThreshold = workerSource && typeof Worker === 'function' ? 250 : Infinity;

export function runPlan(request: PlanRequest, signal: AbortSignal): Promise<PlanResult> {
  return new Promise((resolve, reject) => {
    let worker: Worker | undefined;
    let url: string | undefined;
    const cleanup = () => {
      signal.removeEventListener('abort', abort);
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
    };
    const abort = () => {
      cleanup();
      reject(signal.reason);
    };
    const fallback = () => {
      cleanup();
      if (signal.aborted) return;
      try {
        resolve(sequencePlan(request));
      } catch (err) {
        reject(err);
      }
    };

    if (signal.aborted) return abort();
    if (!workerSource || typeof Worker !== 'function') return fallback();
    signal.addEventListener('abort', abort);
    try {
      url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = ({ data }) => {
        cleanup();
        resolve(data);
      };
      worker.onerror = (event) => {
        event.preventDefault();
        fallback();
      };
      worker.onmessageerror = fallback;
      worker.postMessage(request);
    } catch {
      fallback();
    }
  });
}
