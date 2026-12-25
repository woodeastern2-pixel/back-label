import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // OG 이미지용 한글 폰트만 서버리스 번들에 포함한다.
  // (data/snapshot.json 은 `import` 로 이미 번들됨 · data/public-raw 218MB 같은 원본은 절대 번들에 넣지 않는다)
  outputFileTracingIncludes: {
    '/**': ['./assets/fonts/**/*'],
  },
};

export default nextConfig;
