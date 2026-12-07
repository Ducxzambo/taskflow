import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiTarget = process.env.TASKFLOW_API_TARGET || 'http://localhost:5000'
const apiProxy = { '/api': apiTarget }

// https://vite.dev/config/
export default defineConfig({
  devtools: false,
  plugins: [react()],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
})
