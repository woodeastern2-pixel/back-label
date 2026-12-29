import 'server-only';
/** 서버 전용 진입점 — 순수 빌더는 lib/v91-model.ts (테스트에서 직접 import). */
export {
  buildV91HomeModel,
  buildV10CategoryModel,
  buildAllV10Models,
  V91_QUESTION_SLUG,
  V91_DEFAULT_DB_DATE,
} from './v91-model';
