import { describe, test, expect } from 'bun:test';
import { proxyFinance } from '../apps/web/finance-proxy';
describe('finance proxy boundary', () => {
  test('rejects foreign origins and rebound hosts before contacting the private service', async () => {
    const badOrigin = new Request('http://localhost:3000/finance/api/thu', { method: 'POST', headers: { Origin: 'https://other.example', 'Content-Type': 'application/json' }, body: '{}' });
    expect((await proxyFinance(badOrigin, 'http://127.0.0.1:1')).status).toBe(403);
    expect((await proxyFinance(new Request('http://evil.example/finance/'), 'http://127.0.0.1:1')).status).toBe(403);
  });
  test('rejects non-JSON writes and oversized bodies', async () => {
    expect((await proxyFinance(new Request('http://localhost:3000/finance/api/thu', { method: 'POST', body: '{}' }), 'http://127.0.0.1:1')).status).toBe(415);
    const big = new Request('http://localhost:3000/finance/api/thu', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(1024 * 1024 + 1) });
    expect((await proxyFinance(big, 'http://127.0.0.1:1')).status).toBe(413);
  });
  test('canonical slash keeps relative finance assets in the module', async () => {
    const response = await proxyFinance(new Request('http://localhost:3000/finance'), 'http://127.0.0.1:1');
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('/finance/');
  });
});
