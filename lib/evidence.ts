/** v8.3 — 버전·커밋·테스트 수·시연 영상 등 출처 및 검증 메타데이터 (data/evidence.json 단일 출처). */
import raw from '@/data/evidence.json';

export interface EvidenceMeta {
  version: string;
  title: string;
  appCommit: string;
  docsCommit: string;
  previousVersion: string;
  previousDemoUrl: string;
  previousDemoVersion: string;
  demoCaptionUrl: string;
  previousAppCommit: string;
  previousDocsCommit: string;
  testCount: number;
  staticPages: number;
  node: string;
  npm: string;
  demoVideoUrl: string;
  demoSeconds: number;
  demoVersion: string;
  demoYouTubeUrl?: string;
  demoResolution?: string;
  demoAudio?: string;
  demoNote?: string;
  liveUrl: string;
  liveCommit: string;
  liveDeploymentId: string;
  liveStatus: string;
  genrankQuestionUrl: string;
  baselineWeek: string;
  dbSourceDate: string;
  apiWeek: string;
}

export const EVIDENCE = raw as EvidenceMeta;

export function shortSha(sha: string): string {
  const s = String(sha ?? '').trim();
  if (!s || s === 'PENDING') return '커밋 대기';
  return s.slice(0, 7);
}

export const RUN_COMMANDS = ['npm ci', 'npm test', 'npm run build', 'npm start'] as const;
export const LOCAL_URL = 'http://localhost:3000';
export const GENRANK_WEB = 'https://www.genrank.com/ko-kr';
