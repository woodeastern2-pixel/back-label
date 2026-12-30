/**
 * 로컬 프로덕션 화면에서 대표 질문 한 건만 공개 API로 조회할 때 사용한다.
 * PUBLIC_API=1 PREVIEW_PORT=3195 REQUIRE_LIVE=1 node scripts/preview-origin.mjs node scripts/verify-v8_2.mjs
 * 서버 키·클라이언트 헤더는 전송하지 않는다. 외부 응답은 변환 없이 전달한다.
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const question = 'food-frozen-best-general';
export const api = '/api/genrank/' + question;
const remote = 'https://back-label.amplify.app' + api;
const host = '127.0.0.1';

export async function previewOrigin({ port = Number(process.env.PREVIEW_PORT || 3195) } = {}) {
  if (process.env.BASE) return { base: process.env.BASE, errors: [], close() {} };
  const errors = [];
  const publicApi = process.env.PUBLIC_API === '1';
  const nextPort = publicApi ? port + 1 : port;
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', host, '-p', String(nextPort)], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  let proxy;
  const close = () => {
    proxy?.close();
    proxy?.closeAllConnections();
    server.kill();
  };
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      assert.equal(server.exitCode, null, 'next start 실패');
      ready = await fetch('http://' + host + ':' + nextPort + '/robots.txt').then(r => r.ok).catch(() => false);
      if (ready) break;
      await wait(200);
    }
    assert.ok(ready, 'next start 시간 초과');
    if (publicApi) {
      proxy = createServer(async (req, res) => {
        try {
          if (req.method === 'GET' && req.url === api) {
            const upstream = await fetch(remote, { signal: AbortSignal.timeout(6500), redirect: 'error' });
            const body = Buffer.from(await upstream.arrayBuffer());
            res.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') || 'application/json', 'Cache-Control': 'no-store' });
            res.end(body);
            const data = JSON.parse(body);
            console.log(remote, upstream.status, data.source, data.week, data.rows?.length);
            if (!upstream.ok || !['live', 'cache'].includes(data.source) || data.reason || data.omitted ||
                data.rows.length !== data.baseline.answers || data.slug !== question) errors.push('공개 API 불완전 응답');
            return;
          }
          const upstream = request({ hostname: host, port: nextPort, path: req.url, method: req.method, headers: req.headers }, r => {
            res.writeHead(r.statusCode, r.headers);
            r.pipe(res);
          });
          upstream.on('error', () => res.destroy());
          req.pipe(upstream);
        } catch (err) { errors.push(err.message); res.destroy(); }
      });
      proxy.listen(port, host);
      await once(proxy, 'listening');
    }
    return { base: 'http://' + host + ':' + port, errors, close };
  } catch (err) {
    close();
    throw err;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, ...args] = process.argv.slice(2);
  assert.ok(command, '실행할 검증 명령을 인자로 지정하세요.');
  const preview = await previewOrigin();
  try {
    console.log('BASE=' + preview.base);
    const child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, BASE: preview.base } });
    for (const event of ['SIGTERM', 'SIGINT']) process.once(event, () => child.kill(event));
    const [code] = await once(child, 'exit');
    process.exitCode = code ?? 1;
    if (preview.errors.length) console.warn(preview.errors);
  } finally {
    preview.close();
  }
}
