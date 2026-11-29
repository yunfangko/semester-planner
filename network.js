// Bound network waits without automatically replaying writes.
export async function boundedFetch(input, options = {}, timeoutMs = 20000) {
  const controller = new AbortController();
  const signal = options.signal || input?.signal;
  const abort = () => controller.abort(signal.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(new Error('連線逾時，請確認網路後重試；若正在儲存，請重新整理確認結果。')), timeoutMs);
  try {
    return await fetch(input, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
