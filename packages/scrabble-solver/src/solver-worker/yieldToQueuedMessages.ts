/**
 * Messages queued behind a handler dispatch only between macrotasks - a
 * MessageChannel round-trip lets them register before an expensive solve.
 */
export function yieldToQueuedMessages(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => resolve();
    port2.postMessage(null);
  });
}
