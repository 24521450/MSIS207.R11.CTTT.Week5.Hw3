import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const { PORT = '3001' } = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  return {
    root: 'frontend',
    envDir: process.cwd(),
    esbuild: { jsx: 'automatic' },
    build: { outDir: '../dist', emptyOutDir: true },
    server: { proxy: { '/api': 'http://127.0.0.1:' + PORT } },
  };
});
