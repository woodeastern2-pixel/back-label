import type { Metadata } from 'next';
import { snapshot } from '@/lib/snapshot';
import { ScanStudio } from '@/components/ScanStudio';
import './scan.css';

export const metadata: Metadata = {
  title: '뒷면 찍기 — 간식 뒷면 라벨 판정',
  description:
    '식품 뒷면 라벨을 사진으로 찍으면 브라우저 안에서만 무료 OCR(한국어+영어)로 원재료명·감미료·알레르기·열량·당류·나트륨·원산지를 읽어 부모 확인 순서대로 판정 카드를 먼저 보여 줍니다. 식약처 공개 DB(회수·어린이 품질인증·해외직구 차단) 대조까지 바로. 서버 업로드 0건 · API 키 0개.',
  alternates: { canonical: '/scan' },
  twitter: { card: 'summary_large_image', title: '간식 뒷면 찍기 · 뒷면 스티커', images: ['/api/og?type=scan'] },
  openGraph: {
    url: '/scan',
    images: [{ url: '/api/og?type=scan', width: 1200, height: 630, alt: '간식 뒷면 찍기' }],
    title: '뒷면 찍기 — 간식 뒷면 라벨 판정 · 뒷면 스티커',
    description: '뒷면 라벨을 찍으면 판정부터 먼저 — 감미료·알레르기·영양 숫자·원산지·식약처 공개 DB 대조. 사진은 기기 안에서만 분석됩니다.',
  },
};

export const dynamic = 'force-static';

export default function ScanPage() {
  // 질문 링크만 내려 보낸다. 사진·검색어로 서버에 제품 조회를 요청하지 않는다.
  const sources = Object.fromEntries(snapshot.products.map((p) => [p.slug, p.quote?.questionSlug ?? p.questions[0]]));
  return <ScanStudio sources={sources} dbDate={snapshot.mfds.fetchedAt?.slice(0, 10)} />;
}
