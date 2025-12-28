export async function withRetry<T>(fn: () => Promise<T>, opts?: { retries?: number; delayMs?: number; factor?: number }) {
  const retries = opts?.retries ?? 3;
  let delay = opts?.delayMs ?? 200;
  const factor = opts?.factor ?? 2;
  let lastErr: any;
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i === retries) break;
      await new Promise(res => setTimeout(res, delay));
      delay *= factor;
    }
  }
  throw lastErr;
}
