import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Merge .env files (in this dir) with shell env so either source works.
  const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') }
  const apiPort = env.API_PORT || '8787'   // must match the backend's API_PORT
  const webPort = Number(env.WEB_PORT) || 5173

  return {
    plugins: [react()],
    server: {
      port: webPort,
      // Forward API calls to node/server.js during dev (`npm run serve` there).
      proxy: {
        '/api': `http://localhost:${apiPort}`,
      },
    },
  }
})
