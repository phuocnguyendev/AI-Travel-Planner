import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  // Standalone output for a lean Docker runtime image (monorepo-aware).
  output: 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  images: {
    domains: ['images.unsplash.com', 'localhost'],
  },
};

export default nextConfig;
