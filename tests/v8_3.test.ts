import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { EVIDENCE } from '../lib/evidence';
import { snapshot } from '../lib/snapshot';

const file = (path: string) => new URL('../' + path, import.meta.url);
const read = (path: string) => readFileSync(file(path), 'utf8');

test('v8.3 증빙의 시연·자막·코드·문서·제출문을 함께 배포한다', () => {
  assert.equal(EVIDENCE.version, 'v8.3');
  assert.equal(EVIDENCE.demoVersion, EVIDENCE.version);
  for (const id of [EVIDENCE.appCommit, EVIDENCE.docsCommit]) assert.match(id, /^[0-9a-f]{40}$/);
  assert.equal(readFileSync(file('public' + EVIDENCE.demoVideoUrl)).toString('ascii', 4, 8), 'ftyp');
  assert.match(read('public' + EVIDENCE.demoCaptionUrl), /^WEBVTT/);
  assert.ok(existsSync(file('docs/demo/captions-v8-3.srt')));
  assert.ok(existsSync(file('docs/implementation-v8_3.md')));
  const copy = read('docs/submission-v8_3.md').split('<!-- DESC1-START -->')[1].split('<!-- DESC1-END -->')[0].trim();
  assert.ok(copy.length > 0 && copy.length <= 2000);
  assert.ok(copy.slice(0, 300).includes(EVIDENCE.genrankQuestionUrl));
  assert.ok(copy.includes('당류가 낮은 건 라라스윗, 열량이 낮은 건 빠삐코예요.'));
});

test('v8.3 어댑터 고정·57개 질문·README 최상단 v2 API 호출 계약 보존', () => {
  const config = JSON.parse(read('amplify.jsonc'));
  assert.equal(config.deploy.build, 'npx @aws-amplifygen3/adapter-nextjs@1.1.0');
  assert.equal(snapshot.questions.length, 57);
  const head = read('README.md').split('\n').slice(0, 34).join('\n');
  for (const key of ['GenRank API v2 호출 계약', 'GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko',
    'GET /api/genrank/{slug}', 'GENRANK_API_KEY', '57개', '404', '429', 'X-GenRank-Stale']) assert.ok(head.includes(key), key);
});
