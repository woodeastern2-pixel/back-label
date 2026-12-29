/**
 * 상태 안내 7종의 단일 출처(v10에서 재현 명령 갱신).
 * 화면 문구는 실제 컴포넌트(LiveDiscovery.tsx · HomeSearch.tsx · ScanStudio.tsx)가 쓰는 문자열 그대로다.
 * /states SSR 도움말 페이지와 테스트가 이 목록을 함께 읽는다.
 * 정상 홈 HTML에는 이 오류 문구들이 렌더되지 않는다(footer에는 이름만 있는 접기 링크).
 */

export type StateKey = 'normal' | 'empty' | 'delay' | 'api-error' | 'no-key' | 'camera-denied' | 'ocr-fail';

export interface StateDoc {
  key: StateKey;
  /** 표에 쓰는 짧은 이름 */
  name: string;
  /** 화면에 그대로 나타나는 문구 */
  wording: string[];
  /** 이어서 할 수 있는 것 */
  next: string;
  /** 개별 캡처 (public 경로) */
  capture: string;
  /** 재현 방법 (로컬 프로덕션 빌드 기준, npm run verify:v10이 실제로 실행) */
  reproduce: string[];
  /** 캡처 상단 설명 */
  caption: string;
}

export const STATE_NOTE = '물리폰 미검증 · 390×844 viewport · 합성 라벨';

export const STATES: StateDoc[] = [
  {
    key: 'normal',
    name: '정상',
    wording: [
      '이번 주 2026-12-27 실시간 조회 · GenRank.com API',
      '배지: 실시간 조회 2026-12-27 (최근 정상 조회 2026-12-27)',
      '지난 주 0/6 → 이번 주 2/6',
    ],
    next: '기준 탭·빈칸 뒤집기로 결정 저장까지 같은 흐름',
    capture: '/states/state-normal.png',
    reproduce: [
      '프로덕션 빌드에 GENRANK_API_KEY를 둔 서버를 띄운다.',
      '홈(/)을 열면 클라이언트가 /api/genrank/food-frozen-best-general을 한 번 조회해 실시간 배지와 지난 주→이번 주 변화를 그린다.',
      'verify:v10: REQUIRE_LIVE=1로 홈의 discovery-live가 실시간/최근 정상 조회가 될 때까지 기다려 확인한다.',
    ],
    caption: 'normal — 정상 · 실시간 조회 2026-12-27',
  },
  {
    key: 'empty',
    name: '빈 결과 (검색)',
    wording: [
      '일치하는 제품이 없어요. 이름을 줄이거나 뒷면을 찍어 보세요.',
      '뒷면 사진으로 확인하기 →',
      '(질문 응답 0건일 때) 이 질문의 응답에서 읽을 수 있는 값이 없습니다.',
    ],
    next: '검색어 줄이기 · /scan으로 뒷면 사진 확인',
    capture: '/states/state-empty.png',
    reproduce: [
      '홈(/)의 「다른 간식 찾기」 토글을 연다.',
      '검색창에 없는 이름(예: 없는제품xyz)을 입력한다.',
      '역할 status의 0건 안내와 /scan 링크가 뜨고, 다른 검색어로 바꾸면 즉시 정상 목록으로 복구된다.',
    ],
    caption: 'empty — 빈 결과 · 검색 0건 안내 + 뒷면 사진으로 확인하기',
  },
  {
    key: 'delay',
    name: '지연',
    wording: [
      '응답이 늦어 기준 주 스냅샷으로 표시합니다.',
      '다시 조회',
    ],
    next: '다시 조회 · 기준 주(2026-12-20) 스냅샷 값으로 같은 흐름',
    capture: '/states/state-delay.png',
    reproduce: [
      '/api/genrank/** 요청을 응답 없이 두면 클라이언트가 7초 뒤 중단한다(서버는 3.5초에 요청 취소).',
      '발견 블록 위 role=status 안내에 「응답이 늦어…」와 「다시 조회」 버튼이 뜬다.',
      '요청을 정상으로 되돌린 뒤 「다시 조회」를 누르면 실시간 조회로 복구되고, 검색 입력 등 화면 상태는 유지된다.',
    ],
    caption: 'delay — 지연 · 7초 타임아웃 후 기준 주 스냅샷 + 다시 조회',
  },
  {
    key: 'api-error',
    name: 'API 실패 / 429',
    wording: [
      'GenRank.com 응답을 불러오지 못해 기준 주 스냅샷으로 표시합니다.',
      '조회 한도에 도달해 잠시 후 다시 갱신합니다. (429)',
      '다시 조회 · 배지 스냅샷 기준일 2026-12-20 · 기준 주 2026-12-20 스냅샷 · GenRank.com API',
    ],
    next: '다시 조회 · SSR로 먼저 그린 기준 주 값과 근거 문장은 그대로 유지',
    capture: '/states/state-api-error.png',
    reproduce: [
      '/api/genrank/** 요청을 중단(abort)하거나 429를 돌려준다(429는 retry-after 뒤까지 일시 중지).',
      '발견 블록이 스냅샷 배지와 사유·「다시 조회」를 보여 주고, 스티커의 이번 주 줄은 「이번 주 응답을 불러오지 못해 기준 주 비교 유지」로 바뀐다.',
      '첫 HTML의 식약처 값·GenRank 원문 인용·근거 문장은 그대로 남는다.',
    ],
    caption: 'api-error — API 실패 · 스냅샷 기준일 + 사유 + 다시 조회',
  },
  {
    key: 'no-key',
    name: '키 없음',
    wording: [
      '서버에 조회 키가 없어 기준 주 스냅샷으로 표시합니다.',
      '다시 조회 · 배지 스냅샷 기준일 2026-12-20',
    ],
    next: '스냅샷 값으로 기준 탭·뒤집기·결정 저장까지 같은 선택 흐름',
    capture: '/states/state-no-key.png',
    reproduce: [
      'GENRANK_API_KEY를 빈 값으로 둔 별도 서버(GENRANK_API_KEY=\'\' npm start)를 띄운다.',
      '홈(/)의 /api/genrank/{slug} 응답이 source: "snapshot", reason: "unconfigured"로 돌아온다.',
      '화면에 「서버에 조회 키가 없어…」 안내가 뜨고 값은 data/snapshot.json(2026-12-20)에서 그대로 나온다.',
    ],
    caption: 'no-key — 키 없음 · 기준 주 스냅샷 안내',
  },
  {
    key: 'camera-denied',
    name: '카메라 권한 거부',
    wording: [
      '카메라 권한이 거부되었거나 카메라가 없으면 사진 파일 선택 또는 샘플 라벨로 바로 체험으로 같은 흐름을 이어서 확인할 수 있습니다.',
    ],
    next: '사진 파일 선택 · 샘플 라벨로 바로 체험 · 홈 검색',
    capture: '/states/state-camera-denied.png',
    reproduce: [
      '/scan을 카메라가 없는 환경(헤드리스)이나 권한 거부 상태로 연다.',
      '카메라 영역 아래 안내 문구와 「사진 파일 선택」·「샘플 라벨로 바로 체험」 버튼이 보인다.',
      '샘플 라벨로 바로 체험을 누르면 카메라 없이 OCR→식약처 대조→저장 흐름을 끝까지 마친다.',
    ],
    caption: 'camera-denied — /scan 카메라 권한 거부·없음 안내',
  },
  {
    key: 'ocr-fail',
    name: '손상 OCR 실패',
    wording: [
      '사진을 읽지 못했습니다.',
      '선택한 파일이 사진(JPG·PNG)이 아니거나 손상되어 OCR이 읽지 못했습니다.',
      '카메라 권한이 거부되었거나 사진이 흐리면 사진 파일 선택으로 다른 사진을 넣거나 샘플 라벨로 바로 체험을 눌러 흐름을 이어서 볼 수 있어요. 사진은 서버로 보내지 않았습니다.',
      '다시 시도',
    ],
    next: '다른 사진 · 샘플 라벨 · 홈 검색으로 같은 선택 흐름',
    capture: '/states/state-ocr-fail.png',
    reproduce: [
      '/scan에서 사진이 아닌 파일(not-an-image.txt)이나 손상된 이미지를 파일 선택으로 넣는다.',
      'role=alert 영역에 「사진을 읽지 못했습니다.」와 사유·대체 경로·「다시 시도」가 뜬다.',
      '사진은 서버로 보내지 않으며, 「샘플 라벨로 바로 체험」이나 올바른 사진으로 바꾸면 OCR이 정상 진행된다.',
    ],
    caption: 'ocr-fail — 손상 OCR 실패 · 사진을 읽지 못했습니다 + 대체 경로',
  },
];

export const STATE_BY_KEY: Record<StateKey, StateDoc> = Object.fromEntries(STATES.map((s) => [s.key, s])) as Record<
  StateKey,
  StateDoc
>;
