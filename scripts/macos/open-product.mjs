import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const systemExecute = promisify(execFile);
export function productUrl(port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid product port.');
  return `http://127.0.0.1:${port}/cases`;
}

/** Browser handoff never changes Host lifetime or business data. */
export async function openProductPage({ port, commit }, { platform = process.platform, fetcher = fetch, execute = systemExecute } = {}) {
  const url = productUrl(port), origin = `http://127.0.0.1:${port}`;
  try {
    const response = await fetcher(`${origin}/api/health`, { signal: AbortSignal.timeout(2000), redirect: 'error' });
    const health = await response.json();
    if (!response.ok || health.contract !== 'aurora.health/1' || health.service !== 'optracall-aurora-local'
      || health.status !== 'ok' || health.runtime?.commit !== commit) throw new Error('Unverified Host.');
    const page = await fetcher(url, { signal: AbortSignal.timeout(2000), redirect: 'error' });
    if (!page.ok || !page.headers.get('content-type')?.toLowerCase().includes('text/html')) throw new Error('Product entry unavailable.');
  } catch {
    return { state: 'manual', url, reason: 'product_unavailable', message: '前端入口暂未核实，未请求浏览器；请核对服务后手动访问此地址。' };
  }
  if (platform !== 'darwin') return { state: 'manual', url, reason: 'not_macos', message: '请在浏览器中打开此地址。' };
  try {
    await execute('/usr/bin/open', [url], { timeout: 5000, encoding: 'utf8' });
    return { state: 'requested', url, message: '已请求默认浏览器打开前端；如未显示，可手动访问此地址。' };
  } catch {
    return { state: 'manual', url, reason: 'automatic_open_failed', message: '自动打开浏览器未完成，服务未因此停止；请手动访问此地址。' };
  }
}
