/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['node-sqlite3-wasm', 'pg', 'pdf-parse'],
  outputFileTracingIncludes: {
    '/api/**': ['./node_modules/node-sqlite3-wasm/dist/**/*'],
  },
};

export default nextConfig;
