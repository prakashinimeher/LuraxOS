import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildProxiedHtml,
  handleApiRequest,
  isDisallowedHostname,
  validatePublicUrl,
} from './apiHandlers.ts';

test('validatePublicUrl blocks loopback and private network targets', () => {
  assert.equal(isDisallowedHostname('localhost'), true);
  assert.equal(isDisallowedHostname('127.0.0.1'), true);
  assert.equal(isDisallowedHostname('192.168.1.10'), true);
  assert.equal(isDisallowedHostname('10.0.0.5'), true);
  assert.equal(validatePublicUrl('http://127.0.0.1:3000/secret'), null);
  assert.equal(validatePublicUrl('file:///etc/passwd'), null);
  assert.ok(validatePublicUrl('https://example.com/path'));
});

test('handleApiRequest handles ping, network info, and netlify function prefix', async () => {
  const pingRes = await handleApiRequest(new Request('https://site.netlify.app/.netlify/functions/api/network/ping'));
  assert.equal(pingRes.status, 200);
  const pingBody = (await pingRes.json()) as { ok: boolean };
  assert.equal(pingBody.ok, true);

  const infoRes = await handleApiRequest(
    new Request('https://site.netlify.app/api/network/info', {
      headers: { host: 'site.netlify.app' },
    }),
    '203.0.113.42'
  );
  assert.equal(infoRes.status, 200);
  const infoBody = (await infoRes.json()) as { clientIp: string; host: string };
  assert.equal(infoBody.clientIp, '203.0.113.42');
  assert.equal(infoBody.host, 'site.netlify.app');
});

test('handleApiRequest validates DNS hostnames and browser download URLs', async () => {
  const badDns = await handleApiRequest(new Request('http://localhost/api/network/dns?host=localhost'));
  assert.equal(badDns.status, 400);

  const badDl = await handleApiRequest(
    new Request('http://localhost/api/browser/download?url=http://192.168.0.1/file.zip')
  );
  assert.equal(badDl.status, 400);
});

test('buildProxiedHtml injects valid script without regex corruption', () => {
  const out = buildProxiedHtml('<html><head></head><body><p>Hello</p></body></html>', 'https://example.com');
  assert.ok(out.includes('lurax-proxy-download'));
  assert.ok(!out.includes('</h<'));
});
