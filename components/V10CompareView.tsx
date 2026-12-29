'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  basisLabel,
  compareFit,
  compareRows,
  lowerBy,
  readCompare,
  removeCompare,
  subscribeCompare,
  type CompareItem,
} from '@/lib/v10-compare';
import {
  compareProfileNotes,
  DEFAULT_PROFILE,
  normalizeProfile,
  parseKeywords,
  readProfile,
  saveProfile,
  subscribeProfile,
  type ChildProfile,
} from '@/lib/v10-profile';

function ItemHead({ item, onRemove }: { item: CompareItem; onRemove: () => void }) {
  return (
    <div className="v10-item-head" data-testid={`v10-compare-item-${item.slug}`}>
      <div>
        <p className="v10-item-name">{item.name}</p>
        <p className="v10-item-meta">
          {item.exact
            ? `식약처 공개 DB 이름 일치 · ${basisLabel(item.basis)}${item.date ? ` · 기준일 ${item.date}` : ''}`
            : '식약처 공개 DB 이름 정확 일치 없음 · 포장 확인'}
        </p>
      </div>
      <button type="button" className="v10-remove" onClick={onRemove} data-testid={`v10-compare-remove-${item.slug}`}>
        빼기
      </button>
    </div>
  );
}

/**
 * v10 「두 제품 나란히 비교」 + 「내 아이 기준」.
 * 같은 기준량(100ml/100g)일 때만 막대로 비교하고, 기준이 다르면 환산하지 않고 '기준 다름'이라고 적는다.
 * 품질·건강 판정은 하지 않는다 — 사용자가 정한 기준선·메모와 숫자가 낮은 쪽만 표시한다.
 */
export function V10CompareView() {
  const [items, setItems] = useState<CompareItem[]>([]);
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<ChildProfile>(DEFAULT_PROFILE);
  const [sugarWatch, setSugarWatch] = useState(false);
  const [sugarLine, setSugarLine] = useState('5');
  const [lowSugar, setLowSugar] = useState(false);
  const [avoid, setAvoid] = useState('');
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    const syncItems = () => setItems(readCompare());
    const syncProfile = () => {
      const p = readProfile();
      setProfile(p);
      setSugarWatch(p.sugarWatch);
      setSugarLine(String(p.sugarLine));
      setLowSugar(p.lowSugarInterest);
      setAvoid(p.avoidKeywords);
    };
    syncItems();
    syncProfile();
    setReady(true);
    const offItems = subscribeCompare(syncItems);
    const offProfile = subscribeProfile(syncProfile);
    return () => {
      offItems();
      offProfile();
    };
  }, []);

  function onSubmitProfile(e: React.FormEvent) {
    e.preventDefault();
    const line = Number(sugarLine);
    const next = saveProfile(
      normalizeProfile({
        sugarWatch,
        sugarLine: Number.isFinite(line) ? line : DEFAULT_PROFILE.sugarLine,
        lowSugarInterest: lowSugar,
        avoidKeywords: avoid,
      }),
    );
    setProfile(next);
    setSugarLine(String(next.sugarLine));
    setAvoid(next.avoidKeywords);
    setSavedMsg(`저장했어요 · 이 브라우저에만 보관돼요${parseKeywords(next.avoidKeywords).length ? ` (메모 ${parseKeywords(next.avoidKeywords).join(', ')})` : ''}`);
  }

  const a = items[0] ?? null;
  const b = items[1] ?? null;
  const fit = a && b ? compareFit(a, b) : null;
  const rows = a && b ? compareRows(a, b) : [];
  const sugarLower = a && b ? lowerBy(a, b, 'sugar') : null;
  const notes = a && b ? compareProfileNotes(profile, a, b, sugarLower) : [];
  const profileOn = profile.sugarWatch || profile.lowSugarInterest || parseKeywords(profile.avoidKeywords).length > 0;

  return (
    <div className="v10-page" data-testid="v10-compare-view">
      <div className="v10-sheet">
        <header className="v10-head">
          <p className="v10-kicker">내 아이 기준 · 두 제품 나란히 비교</p>
          <h1 className="v10-title">두 제품 나란히 비교</h1>
          <p className="v10-lead">
            같은 기준량(100ml 또는 100g당)일 때만 막대로 나란히 보여 드려요. 기준량이 다르면 환산하지 않고 ‘기준 다름’이라고
            적어요. 식약처 공개 DB 이름이 정확히 일치하지 않는 제품은 숫자를 지어내지 않아요.
          </p>
        </header>

        <section className="v10-profile" id="profile" data-testid="v10-profile" aria-labelledby="v10-profile-title">
          <h2 id="v10-profile-title">내 아이 기준</h2>
          <p className="v10-profile-note">
            이 브라우저(localStorage)에만 저장돼요. 건강·품질 판정이 아니라 내가 정한 기준선과 메모로 카드·비교 화면을 표시만 해요.
          </p>
          <form className="v10-profile-form" onSubmit={onSubmitProfile}>
            <div className="v10-profile-row">
              <label className="v10-check">
                <input
                  type="checkbox"
                  checked={sugarWatch}
                  onChange={(e) => setSugarWatch(e.target.checked)}
                  data-testid="v10-profile-sugar"
                />
                <span>당류 덜 보기</span>
              </label>
              <label className="v10-line-field">
                <span>기준선</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={50}
                  step={0.5}
                  value={sugarLine}
                  onChange={(e) => setSugarLine(e.target.value)}
                  data-testid="v10-profile-line"
                />
                <span>g 이하</span>
              </label>
            </div>
            <label className="v10-check">
              <input
                type="checkbox"
                checked={lowSugar}
                onChange={(e) => setLowSugar(e.target.checked)}
                data-testid="v10-profile-low"
              />
              <span>무·저당 관심 (이름에 저당·제로·무설탕 등 표기)</span>
            </label>
            <label className="v10-field">
              <span>피할 재료 메모 (쉼표로 구분)</span>
              <input
                type="text"
                placeholder="예: 땅콩, 우유"
                autoComplete="off"
                value={avoid}
                onChange={(e) => setAvoid(e.target.value)}
                data-testid="v10-profile-avoid"
              />
            </label>
            <p className="v10-profile-hint">
              원재료·알레르기 정보는 이 데이터에 없어요. 이름에 메모한 재료가 겹치면 알려 드리고, 아니어도 “포장 확인”이라고 적어요.
            </p>
            <div className="v10-profile-actions">
              <button type="submit" className="v10-save" data-testid="v10-profile-save">
                기준 저장
              </button>
              <p role="status" className="v10-status" data-testid="v10-profile-status">
                {savedMsg || (ready && profileOn ? `저장된 기준: 기준선 ${profile.sugarLine}g · 메모 ${parseKeywords(profile.avoidKeywords).join(', ') || '없음'}` : '')}
              </p>
            </div>
          </form>
        </section>

        <section className="v10-compare" data-testid="v10-compare" aria-labelledby="v10-compare-title">
          <h2 id="v10-compare-title">비교함 ({items.length}/2)</h2>

          {!ready ? (
            <p className="v10-empty">비교함을 불러오는 중이에요.</p>
          ) : items.length === 0 ? (
            <div className="v10-empty" data-testid="v10-compare-empty">
              <p>
                <b>비교함이 비어 있어요.</b> 홈의 제품 카드에서 <b>[비교 담기]</b>를 누르거나, 검색 결과에서 [비교 담기]를 눌러 두 제품까지
                담아 주세요.
              </p>
              <Link href="/" className="v10-to-home" data-testid="v10-compare-home-link">
                홈에서 제품 고르기 →
              </Link>
            </div>
          ) : (
            <>
              <div className="v10-items">
                {a ? <ItemHead item={a} onRemove={() => setItems(removeCompare(a.slug))} /> : null}
                {b ? <ItemHead item={b} onRemove={() => setItems(removeCompare(b.slug))} /> : null}
              </div>

              {!b ? (
                <div className="v10-empty" data-testid="v10-compare-one">
                  <p>
                    <b>1개 담김(1/2).</b> 하나 더 담으면 같은 기준량으로 나란히 비교해 드려요.
                  </p>
                  <Link href="/" className="v10-to-home">
                    하나 더 담으러 가기 →
                  </Link>
                </div>
              ) : fit === 'basis-different' ? (
                <div className="v10-warn" data-testid="v10-compare-basis-warn" role="status">
                  <b>기준 다름</b> — {basisLabel(a.basis)}와 {basisLabel(b!.basis)}는 기준량이 달라 환산하지 않았어요. 숫자를 나란히
                  비교하지 않아요. 각 제품의 기준량을 확인해 주세요.
                </div>
              ) : fit === 'missing-db' ? (
                <div className="v10-warn" data-testid="v10-compare-missing-warn" role="status">
                  <b>수치 비교 불가</b> — 식약처 공개 DB 이름이 정확히 일치하는 영양 수치가 없는 제품이 있어요. 숫자를 지어내지 않고
                  “포장 확인”으로 둡니다.
                </div>
              ) : null}

              {a && b ? (
                <div className="v10-table" data-testid="v10-compare-table">
                  <p className="v10-basis-line" data-testid="v10-compare-basis">
                    {fit === 'ok'
                      ? `같은 기준량: ${basisLabel(a.basis)} · 포장 1개 분량 아님 · 식약처 공개 DB 이름 정확 일치 · 기준일 ${a.date ?? b.date ?? ''}`
                      : `기준량: ${basisLabel(a.basis)} vs ${basisLabel(b.basis)} — 막대 비교는 같은 기준량일 때만 해요.`}
                  </p>

                  {rows.map((r) => {
                    const okRow = fit === 'ok';
                    const lower = okRow ? lowerBy(a, b, r.key) : null;
                    return (
                      <div className="v10-row" key={r.key} data-testid={`v10-compare-row-${r.key}`}>
                        <div className="v10-row-head">
                          <b>{r.label}</b>
                          <span>({r.unit})</span>
                        </div>
                        <div className="v10-bar-line">
                          <span className="v10-bar-name">
                            {a.name}
                            {lower === 'a' && profile.sugarWatch && r.key === 'sugar' ? (
                              <em className="v10-low-tag">내 기준: 낮은 쪽</em>
                            ) : null}
                          </span>
                          {okRow ? (
                            <div className="v10-bar-track" aria-hidden="true">
                              <div className={`v10-bar${lower === 'a' && profile.sugarWatch && r.key === 'sugar' ? ' is-pick' : ''}`} style={{ width: `${r.aPct}%` }} />
                            </div>
                          ) : null}
                          <b className="v10-bar-val">{a.exact ? `${r.aText} ${r.unit}` : '포장 확인'}</b>
                        </div>
                        <div className="v10-bar-line">
                          <span className="v10-bar-name">
                            {b.name}
                            {lower === 'b' && profile.sugarWatch && r.key === 'sugar' ? (
                              <em className="v10-low-tag">내 기준: 낮은 쪽</em>
                            ) : null}
                          </span>
                          {okRow ? (
                            <div className="v10-bar-track" aria-hidden="true">
                              <div className={`v10-bar${lower === 'b' && profile.sugarWatch && r.key === 'sugar' ? ' is-pick' : ''}`} style={{ width: `${r.bPct}%` }} />
                            </div>
                          ) : null}
                          <b className="v10-bar-val">{b.exact ? `${r.bText} ${r.unit}` : '포장 확인'}</b>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {notes.length ? (
                <ul className="v10-notes" data-testid="v10-compare-profile-notes">
                  {notes.map((n) => (
                    <li key={n.key} className={`v10-note is-${n.tone}`} data-note={n.key}>
                      {n.text}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          )}
        </section>

        <p className="v10-foot">
          비교 수치는 홈 카드와 같은 식약처 공개 DB(이름 정확 일치 · 포장 1개 분량 아님)에서 왔어요. 품질·건강 순위가 아니며,{' '}
          <Link href="/verify">출처 및 검증</Link> · <Link href="/">홈</Link> · <Link href="/basket">내 목록</Link>에서 더 확인할 수 있어요.
        </p>
      </div>
    </div>
  );
}
