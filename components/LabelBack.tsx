import type { ShelfProduct } from '@/lib/snapshot';
import { genrankQuestionUrl } from '@/lib/slug';
import { DAILY_SUGAR_REFERENCE_G, sugarCubes, sugarDailyPct } from '@/lib/sugar';
import { SAFETY_NOTICE } from '@/lib/site';
import {
  blockedHitLine,
  certHitLine,
  nutritionBaseLine,
  nutritionKcalText,
  nutritionOriginText,
  nutritionSugarText,
  recallHitLine,
} from '@/lib/publicDb';
import { SugarCubes } from './SugarCubes';

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

type ProductLike = Pick<ShelfProduct, 'slug' | 'name' | 'quote' | 'claims' | 'mfds'> & { questions: string[] };

interface Props {
  product: ProductLike;
  week: string;
  /** 공개 공식 DB 전수 대조 범위를 한 줄로 (예: 공개 공식 DB 350,238행 전수 대조 · 영양 76 · …) */
  mfdsShort: string;
}

/** 공개 DB 칸 — 이름이 일치하는 공식 행이 없을 때. */
function DbUnknown() {
  return (
    <div className="lb-val">
      <span className="v v--none">공식 행 없음</span>
      <span className="mark mark--unknown">이름 일치 없음</span>
    </div>
  );
}

/** 공개 DB 칸 — 공식 행에서 이름이 일치해 수치를 그대로 가져온 경우. */
function DbValue({ text, code }: { text: string; code: string }) {
  return (
    <div className="lb-val">
      <span className="v">{text}</span>
      <span className="mark mark--hit">DB 일치</span>
      <span className="lb-code">{code}</span>
    </div>
  );
}

/** 뒷면: 영양정보 · 공개 DB 대조 — 한국 가공식품 뒷면 영양정보 표의 현대적 재해석. */
export function LabelBack({ product, week, mfdsShort }: Props) {
  const c = product.claims;
  const qSlug = product.quote?.questionSlug ?? product.questions[0] ?? '';
  const genrankUrl = genrankQuestionUrl(qSlug);
  const sugar = c.sugar !== null ? sugarCubes(c.sugar) : null;
  const sugarPct = c.sugar !== null ? sugarDailyPct(c.sugar) : 0;
  const recall = product.mfds.recall[0];
  const blocked = product.mfds.blocked[0];
  const certs = product.mfds.cert;
  const nut = product.mfds.nutrition;
  const nutKcal = nutritionKcalText(nut);
  const nutSugar = nutritionSugarText(nut);
  const nutOrigin = nutritionOriginText(nut);

  return (
    <div className="label-back" data-testid="label-back">
      <div className="lb-head">
        <span className="lb-title">
          영양정보<span className="dot">·</span>공개 DB 대조
        </span>
        <span className="lb-week">{week} 측정</span>
      </div>
      <div className="lb-name">{product.name}</div>
      <div className="lb-sub">AI 답변 원문 ↔ 식약처 공개 DB · GenRank.com</div>

      <table className="lb-table" aria-label="AI가 말한 것과 공개 DB 대조표">
        <thead>
          <tr>
            <th scope="col">항목</th>
            <th scope="col">AI가 말한 것</th>
            <th scope="col">공개 DB</th>
          </tr>
        </thead>
        <tbody>
          <tr className="lb-row" data-row="열량">
            <td className="lb-key">열량</td>
            <td>
              <div className="lb-val">
                {c.kcal !== null ? (
                  <>
                    <span className="v">{fmt(c.kcal)}kcal</span>
                    <span className="mark mark--said">기재됨</span>
                  </>
                ) : (
                  <>
                    <span className="v v--none">답변에 없음</span>
                    <span className="mark mark--miss">누락</span>
                  </>
                )}
              </div>
            </td>
            <td>{nutKcal ? <DbValue text={nutKcal} code="NUTRI" /> : <DbUnknown />}</td>
          </tr>

          <tr className="lb-row" data-row="당류">
            <td className="lb-key">당류</td>
            <td>
              <div className="lb-val">
                {c.sugar !== null ? (
                  <>
                    <span className="v">{fmt(c.sugar)}g</span>
                    <span className="mark mark--said">기재됨</span>
                  </>
                ) : (
                  <>
                    <span className="v v--none">답변에 없음</span>
                    <span className="mark mark--miss">누락</span>
                  </>
                )}
              </div>
            </td>
            <td>{nutSugar ? <DbValue text={nutSugar} code="NUTRI" /> : <DbUnknown />}</td>
          </tr>

          {sugar ? (
            <tr className="lb-row lb-row--sugar" data-row="각설탕">
              <td colSpan={3}>
                <div className="lb-sugar" data-testid="sugar-row">
                  <div className="lb-sugar-main">
                    <div className="lb-sugar-line">
                      <span>당류 {fmt(sugar.grams)}g</span>
                      <span className="dot">·</span>
                      <span className="cubes-label">{sugar.label}</span>
                    </div>
                    <div
                      className="lb-gauge"
                      role="img"
                      aria-label={`1일 기준치 ${DAILY_SUGAR_REFERENCE_G}g의 ${sugarPct}%`}
                    >
                      <span className="lb-gauge-fill" style={{ width: `${sugarPct}%` }} />
                    </div>
                    <div className="lb-sugar-note">
                      1일 기준치 참고 · {DAILY_SUGAR_REFERENCE_G}g의 {sugarPct}% · 1개=3g
                    </div>
                  </div>
                  <SugarCubes info={sugar} />
                </div>
              </td>
            </tr>
          ) : null}

          <tr className="lb-row" data-row="원산지">
            <td className="lb-key">원산지</td>
            <td>
              <div className="lb-val">
                {c.origin ? (
                  <>
                    <span className="v">원산지 언급</span>
                    <span className="mark mark--said">기재됨</span>
                  </>
                ) : (
                  <>
                    <span className="v v--none">답변에 없음</span>
                    <span className="mark mark--miss">누락</span>
                  </>
                )}
              </div>
            </td>
            <td>{nutOrigin ? <DbValue text={nutOrigin} code="NUTRI" /> : <DbUnknown />}</td>
          </tr>

          <tr className="lb-row" data-row="감미료">
            <td className="lb-key">감미료</td>
            <td>
              <div className="lb-val">
                {c.sweeteners.length > 0 ? (
                  <>
                    <span className="v v--sw">{c.sweeteners.join('·')}</span>
                    <span className="mark mark--said">기재됨</span>
                  </>
                ) : c.genericSweetener ? (
                  <>
                    <span className="v v--sw">대체당 뭉뚱그림</span>
                    <span className="mark mark--unknown">이름 없음</span>
                  </>
                ) : (
                  <>
                    <span className="v v--none">답변에 없음</span>
                    <span className="mark mark--miss">누락</span>
                  </>
                )}
              </div>
            </td>
            <td>
              <div className="lb-val">
                <span className="v v--none">공개 필드 없음</span>
                <span className="mark mark--unknown">대조 불가</span>
                <span className="lb-code">NUTRI</span>
              </div>
            </td>
          </tr>

          <tr className="lb-row" data-row="품질인증">
            <td className="lb-key">어린이 기호식품</td>
            <td colSpan={2}>
              {certs.length > 0 ? (
                <div className="lb-val lb-val--wide">
                  <span className="v v--long">{certs.map((h) => certHitLine(h)).join(' · ')}</span>
                  <span className="mark mark--hit">DB 일치</span>
                  <span className="lb-code">I0080</span>
                </div>
              ) : (
                <div className="lb-val lb-val--wide">
                  <span className="v v--none">공식 행 없음</span>
                  <span className="mark mark--unknown">이름 일치 없음</span>
                  <span className="lb-code">I0080 · 540건 전수 대조</span>
                </div>
              )}
            </td>
          </tr>

          <tr className="lb-row" data-row="회수">
            <td className="lb-key">회수·판매중지</td>
            <td colSpan={2}>
              {recall ? (
                <div className="lb-val lb-val--wide">
                  <span className="v v--long">{recallHitLine(recall)}</span>
                  <span className="mark mark--hit">DB 일치</span>
                  <span className="lb-code">I0490</span>
                </div>
              ) : (
                <div className="lb-val lb-val--wide">
                  <span className="v v--none">공식 행 없음</span>
                  <span className="mark mark--unknown">이름 일치 없음</span>
                  <span className="lb-code">I0490 · 398건 전수 대조</span>
                </div>
              )}
            </td>
          </tr>

          <tr className="lb-row" data-row="해외직구">
            <td className="lb-key">해외직구 차단</td>
            <td colSpan={2}>
              {blocked ? (
                <div className="lb-val lb-val--wide">
                  <span className="v v--long">{blockedHitLine(blocked)}</span>
                  <span className="mark mark--hit">DB 일치</span>
                  <span className="lb-code">I2715</span>
                </div>
              ) : (
                <div className="lb-val lb-val--wide">
                  <span className="v v--none">공식 행 없음</span>
                  <span className="mark mark--unknown">이름 일치 없음</span>
                  <span className="lb-code">I2715 · 5,479건 전수 대조</span>
                </div>
              )}
            </td>
          </tr>
        </tbody>
      </table>

      <p className="lb-dbmeta" data-testid="lb-dbmeta">
        {nut ? (
          <>
            <b>공개 DB 일치 · {nut.match === 'exact' ? '이름 완전일치' : '이름 포함일치(회사 확인)'}</b> · {nutritionBaseLine(nut)}
            {nut.company.length ? ` · ${nut.company.slice(0, 2).join(' / ')}` : ''}
          </>
        ) : (
          <>
            <b>공개 DB 이름 일치 없음</b> · 공식 영양성분 행에서 같은 이름을 찾지 못해 수치를 비워 둡니다(추정값 없음)
          </>
        )}
      </p>

      <p className="lb-warn">{SAFETY_NOTICE}</p>
      <div className="lb-legend" aria-hidden="true">
        <span>
          <span className="mark mark--said">기재됨</span> AI가 말한 칸
        </span>
        <span>
          <span className="mark mark--miss">누락</span> 말 안 한 칸
        </span>
        <span>
          <span className="mark mark--hit">DB 일치</span> 공개 공식 DB 수치
        </span>
        <span>
          <span className="mark mark--unknown">이름 일치 없음</span> 전수 대조 후 이름 불일치
        </span>
      </div>

      <div className="lb-foot">
        <a href={genrankUrl} target="_blank" rel="noopener noreferrer" data-testid="genrank-link">
          GenRank 원문 ↗
        </a>
        <span>{mfdsShort}</span>
      </div>
    </div>
  );
}
