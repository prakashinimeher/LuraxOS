import test from 'node:test';
import assert from 'node:assert/strict';
import { getExternalSearchUrl, parseBrowserInput } from './browserLogic';

test('parseBrowserInput treats empty and lurax://home as home', () => {
  assert.equal(parseBrowserInput('').kind, 'home');
  assert.equal(parseBrowserInput('  lurax://home ').kind, 'home');
});

test('parseBrowserInput classifies full URLs and bare domains as url', () => {
  const full = parseBrowserInput('https://developer.mozilla.org/en-US/docs');
  assert.equal(full.kind, 'url');
  assert.equal(full.targetUrl, 'https://developer.mozilla.org/en-US/docs');
  assert.equal(full.title, 'developer.mozilla.org');

  const bare = parseBrowserInput('wikipedia.org/wiki/Operating_system');
  assert.equal(bare.kind, 'url');
  assert.equal(bare.targetUrl, 'https://wikipedia.org/wiki/Operating_system');

  const local = parseBrowserInput('localhost:3000');
  assert.equal(local.kind, 'url');
  assert.equal(local.targetUrl, 'http://localhost:3000');
});

test('parseBrowserInput classifies single words and multi-word queries as search', () => {
  const single = parseBrowserInput('typescript');
  assert.equal(single.kind, 'search');
  assert.equal(single.query, 'typescript');
  assert.equal(single.targetUrl, 'lurax://search?q=typescript');

  const multi = parseBrowserInput('best operating systems 2026');
  assert.equal(multi.kind, 'search');
  assert.equal(multi.query, 'best operating systems 2026');
  assert.equal(multi.targetUrl, 'lurax://search?q=best%20operating%20systems%202026');
});

test('getExternalSearchUrl builds engine URLs cleanly', () => {
  assert.equal(
    getExternalSearchUrl('google', 'lurax os'),
    'https://www.google.com/search?q=lurax%20os'
  );
  assert.equal(
    getExternalSearchUrl('wikipedia', 'Unix'),
    'https://en.wikipedia.org/wiki/Special:Search?search=Unix'
  );
});
