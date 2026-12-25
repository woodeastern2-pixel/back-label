import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // 정적 스냅샷(data/*.json)과 OG 전용 한글 폰트(assets/fonts/*.ttf)를 서버리스 번들에 포함한다.
  outputFileTracingIncludes: {
    '/**': ['./data/**/*', './assets/fonts/**/*'],
  },
};

export default nextConfig;
