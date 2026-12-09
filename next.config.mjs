/** @type {import('next').NextConfig} */
function resolveBackendOrigin() {
  const raw = process.env.BACKEND_API_ORIGIN || process.env.NEXT_PUBLIC_API_BASE_URL || '';
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  // Normalize if caller included a trailing /api suffix
  return trimmed.replace(/\/api$/i, '');
}

const backendOrigin = resolveBackendOrigin();

const nextConfig = {
  serverExternalPackages: ['node-sqlite3-wasm', 'pg', 'pdf-parse'],
  outputFileTracingIncludes: {
    '/api/**': ['./node_modules/node-sqlite3-wasm/dist/**/*'],
  },
  async rewrites() {
    if (!backendOrigin) {
      return [];
    }
    return {
      beforeFiles: [
        {
          source: '/api/:path*',
          destination: `${backendOrigin}/api/:path*`,
        },
        {
          source: '/health',
          destination: `${backendOrigin}/health`,
        },
      ],
    };
  },
};

export default nextConfig;
