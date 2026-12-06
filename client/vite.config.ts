import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiTarget = process.env.TASKFLOW_API_TARGET || 'http://localhost:5000'

// https://vite.dev/config/
export default defineConfig({
  devtools: false,
  plugins: [react()],
  server: {
    proxy: {
      '/api/auth': apiTarget,
      '/api/users': apiTarget,
      '/api/admin/users': apiTarget,
      '/api/admin/projects': apiTarget,
    },
  },
})
