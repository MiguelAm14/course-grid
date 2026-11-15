import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: {
      JWT_SECRET: process.env.JWT_SECRET ?? 'e2e-test-secret',
      FRONTEND_URL: process.env.FRONTEND_URL ?? 'http://localhost:5173',
      GOOGLE_CALLBACK_URL:
        process.env.GOOGLE_CALLBACK_URL ??
        'http://localhost:3000/api/auth/google/callback',
    },
  },
});
