import type { NextConfig } from 'next';
const config: NextConfig = {
  reactStrictMode: false,   // the base map loads its data asynchronously; a dev double-mount adds layers to a removed map
  outputFileTracingIncludes: { '/**': ['./data/seed/**'] },
};
export default config;
