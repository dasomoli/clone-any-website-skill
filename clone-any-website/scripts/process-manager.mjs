// Never start a project command or inherit its environment.
export async function waitForUrl(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(2000) });
      if (response.status < 500) return;
    } catch { /* bounded retry with an approved loopback address */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw Error('Approved development server is unavailable');
}
