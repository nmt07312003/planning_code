import { describe, test, expect } from 'bun:test';
import { proxyInvestment } from '../apps/web/investment-proxy';
const down = 'http://127.0.0.1:1';
describe('investment proxy boundary', () => {
  test('rejects foreign origins and rebound hosts before contacting the private service', async () => {
    const badOrigin = new Request('http://localhost:3000/investment/api/kv/watchlists', { method: 'PUT', headers: { Origin: 'https://other.example', 'Content-Type': 'application/json' }, body: '{}' });
    expect((await proxyInvestment(badOrigin, down)).status).toBe(403);
    const badBeacon = new Request('http://localhost:3000/investment/api/kv/watchlists', { method: 'POST', headers: { Origin: 'https://other.example', 'Content-Type': 'text/plain;charset=UTF-8' }, body: '{}' });
    expect((await proxyInvestment(badBeacon, down)).status).toBe(403);
    expect((await proxyInvestment(new Request('http://evil.example/investment/'), down)).status).toBe(403);
  });
  test('accepts same-origin sendBeacon text bodies but no other content types', async () => {
    const beacon = new Request('http://localhost:3000/investment/api/kv/watchlists', { method: 'POST', headers: { Origin: 'http://localhost:3000', 'Content-Type': 'text/plain;charset=UTF-8' }, body: '{"value":1}' });
    expect((await proxyInvestment(beacon, down)).status).toBe(503);
    const form = new Request('http://localhost:3000/investment/api/alerts', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'a=1' });
    expect((await proxyInvestment(form, down)).status).toBe(415);
  });
  test('limits bodies to 10 MB', async () => {
    const big = new Request('http://localhost:3000/investment/api/kv', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(10 * 1024 * 1024 + 1) });
    expect((await proxyInvestment(big, down)).status).toBe(413);
  });
  test('canonical slash keeps relative assets and API calls in the module', async () => {
    const response = await proxyInvestment(new Request('http://localhost:3000/investment?x=1'), down);
    expect(response.status).toBe(308);
    expect(response.headers.get('location')).toBe('/investment/?x=1');
  });
  test('reports an unavailable service in English', async () => {
    const response = await proxyInvestment(new Request('http://localhost:3000/investment/'), down);
    expect(response.status).toBe(503);
    expect(await response.text()).toContain('Investments is currently unavailable');
  });
});
