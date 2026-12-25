// Small post-deploy check for CloudShell. No keys, cookies, or browser installation required.
import assert from 'node:assert/strict';
const base = process.env.BASE || 'https://back-label.amplify.app';
async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'error' });
  assert.ok(response.ok, url + ' HTTP ' + response.status);
  return response;
}
const api = await get(base + '/api/genrank/food-frozen-best-general');
const answer = await api.json();
assert.equal(answer.slug, 'food-frozen-best-general');
assert.ok(answer.rows?.length > 0 && answer.week >= '2026-12-20');
console.log('GenRank.com', answer.week, answer.source, answer.reason || '', '답변', answer.rows.length);
assert.ok(['live', 'cache'].includes(answer.source) && !answer.reason, '최신 인증 조회가 확인되지 않았습니다. 서버 환경변수와 API 상태를 확인하세요.');
for (const route of ['/', '/scan', '/p', '/facts', '/p/불닭볶음면', '/q/food-frozen-best-general', '/basket']) {
  const html = await (await get(base + route)).text();
  assert.match(html, /출처: GenRank\.com/);
  assert.doesNotMatch(html, /GENRANK_API_KEY|grk_|back-label\.amplifyapp\.com/);
  if (route === '/') assert.ok(html.includes('data-testid="home-search"'));
  const image = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1]?.replaceAll('&amp;', '&');
  assert.ok(image && new URL(image).origin === new URL(base).origin, route + ' og:image');
  const result = await get(image);
  assert.match(result.headers.get('content-type'), /^image\/png/);
  const png = Buffer.from(await result.arrayBuffer());
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  console.log('OK',route,'출처 및 공유 이미지');
}
