import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  devtools: false,
  plugins: [react()],
  server: {
    proxy: {
      '/api/auth': process.env.TASKFLOW_API_TARGET || 'http://localhost:5000',
    },
  },
})
