import assert from 'node:assert/strict';
import snapshot from '../data/snapshot.json' with { type: 'json' };

// 분기 전용 합성 응답. 격리된 Playwright context의 GET에서만 사용하며 실제 AI 인용이나 시연 자료가 아니다.
const question = snapshot.questions.find(q => q.slug === 'food-frozen-best-general');
const [a, b] = ['빠삐코', '라라스윗-저당-멜론바'].map(slug => snapshot.products.find(p => p.slug === slug));
const { stats } = question;
const baseline = {
  week: question.weekStart, answers: stats.answers, sugar: stats.sugarStated, kcal: stats.kcalStated,
  sodium: stats.sodiumStated, sweetener: stats.sweetenerSpecific, origin: stats.originStated,
};
const quote = p => p.name + ' 당류 ' + p.mfds.nutrition.sugar.min + 'g';
const dbSugar = p => {
  const { min, max } = p.mfds.nutrition.sugar;
  return (min === max ? String(min) : min + '~' + max) + 'g';
};

function fixture(mode) {
  const rows = question.answers.map(({ modelName }) => ({
    model: modelName, stated: [], entities: [], quotes: {}, snippets: {}, entityMeta: {}, excerpt: '',
  }));
  const row = rows[0];
  const together = mode !== 'separate';
  const stated = mode === 'evidence' || mode === 'only-A';
  for (const p of [a, b]) {
    const r = p === b && !together ? rows[1] : row;
    r.entities.push(p.slug);
    r.entityMeta[p.slug] = { name: p.name, db: !!p.mfds.nutrition };
    const missing = mode === 'only-A' && p === b;
    if (missing) r.entityMeta[p.slug].missing = ['sugar'];
    r.quotes[p.slug] = stated && !missing ? quote(p) : p.name;
    r.excerpt = Object.values(r.quotes).join(' · ');
  }
  if (stated) {
    row.stated = ['당류'];
    row.snippets.sugar = quote(a);
  }
  if (mode === 'partial') rows.pop();
  return {
    slug: question.slug, week: snapshot.meta.nextExpectedWeek, question: question.text, baseline, rows,
    source: mode === 'timeout' ? 'cache' : 'live', omitted: stats.answers - rows.length,
    ...(mode === 'timeout' ? { reason: 'timeout' } : {}),
  };
}

export async function checkPairActions(browser, base) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, locale: 'ko-KR', reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const test = id => page.getByTestId(id);
    const storage = () => page.evaluate(() => localStorage.getItem('back-label:basket:v1'));
    let mode, saved;
    const actions = {};
    await context.route(new URL('/api/genrank/' + question.slug, base).href, route =>
      route.fulfill(mode === 'error' ? { status: 503, json: {} } : { json: fixture(mode) }));
    const blanks = async (openA, openB) => {
      assert.equal(await test('blank-a').getAttribute('aria-expanded'), String(openA), mode + ' A');
      assert.equal(await test('blank-b').getAttribute('aria-expanded'), String(openB), mode + ' B');
    };
    const visit = async (response, kind, label) => {
      mode = response;
      await page.goto(new URL('/', base).href, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-testid="weekly-action"]:not([data-action="pending"])').waitFor();
      assert.equal(await test('weekly-action').getAttribute('data-action'), kind, mode);
      assert.equal(await test('weekly-cta').innerText(), label, mode);
      assert.equal(await test('hero-card').getAttribute('data-slug'), a.slug);
      assert.equal(await test('hero-card').getAttribute('data-b-slug'), b.slug);
      assert.equal(await test('hero-card').getAttribute('data-criterion'), 'sugar');
      assert.equal(await test('decision-form').count(), 0);
      await blanks(false, false);
      if (saved) {
        await test('my-decision-card').waitFor();
        assert.equal(await storage(), saved, mode + ' 응답 후 결정 변경');
      }
      actions[mode] = kind;
    };
    const checkDB = async () => {
      for (const [side, p] of [['a', a], ['b', b]]) {
        const button = test('blank-' + side);
        if (await button.getAttribute('aria-expanded') === 'false') await button.click();
        assert.equal(await test('value-' + side).innerText(), dbSugar(p), mode + ' DB 값 변경');
        assert.ok((await button.innerText()).includes(p.mfds.nutrition.basis));
      }
      if (saved) assert.equal(await storage(), saved, mode + ' 조작 후 결정 변경');
    };

    await visit('separate', 'baseline', '기준 주 비교 보기');
    assert.equal(await test('source-details').getAttribute('open'), null);
    await test('weekly-cta').click();
    await test('quotes-block').waitFor();
    assert.ok((await test('comparable-line').innerText()).includes(baseline.week));
    assert.equal(await test('hero-genrank').getAttribute('href'), question.genrankUrl);
    await blanks(false, false);
    await checkDB();
    // 저장소에 결과를 주입하지 않고 직접 고른 뒤, 이후 응답 교체로 한 글자도 변하지 않는지 확인한다.
    await test('decision-change').click();
    await test('decision-save').click();
    await test('my-decision-card').waitFor();
    saved = await storage();
    assert.equal(JSON.parse(saved)[0].slug, b.slug);

    await visit('evidence', 'evidence', '답변 근거 보기');
    assert.equal(await test('current-quotes').count(), 0);
    await test('weekly-cta').click();
    const citations = await test('current-quotes').locator('blockquote').allInnerTexts();
    assert.equal(citations.length, 2);
    for (const p of [a, b]) {
      assert.ok(citations.some(line => line.includes(quote(p)) && line.includes(question.answers[0].modelName)));
    }
    await blanks(false, false);
    await checkDB();

    await visit('only-A', 'flip', '해당 빈칸 뒤집기 · B');
    await test('weekly-cta').click();
    await blanks(false, true);
    assert.equal(await test('value-b').innerText(), dbSugar(b));
    await checkDB();

    await visit('neither', 'flip', '해당 빈칸 뒤집기 · A');
    await test('weekly-cta').click();
    await blanks(true, false);
    assert.equal(await test('weekly-cta').innerText(), '해당 빈칸 뒤집기 · B');
    await test('weekly-cta').click();
    await blanks(true, true);
    await checkDB();

    for (const failure of ['partial', 'timeout', 'error']) {
      await visit(failure, 'unavailable', '비교 불가·포장 확인');
      const href = new URL(await test('weekly-cta').getAttribute('href'), base);
      assert.equal(href.pathname, '/scan');
      assert.equal(href.searchParams.get('product'), a.slug);
      assert.equal(await test('current-quotes').count(), 0);
      await checkDB();
    }
    assert.deepEqual(errors, []);
    return actions;
  } finally {
    await context.close();
  }
}
