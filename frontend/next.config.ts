import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The project keeps one hand-written AGENTS.md at the repository root. Without these flags
  // `next dev` would recreate frontend/AGENTS.md with its own managed blocks.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  // Tailwind CSS v4 through its Turbopack loader (Next.js 16 builds with Turbopack).
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
      },
    },
  },
};

export default nextConfig;
