import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiTarget = process.env.TASKFLOW_API_TARGET || 'http://localhost:5000'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [react()],
  server: {
    proxy: {
      '^/api(?:/|$)': apiTarget,
    },
  },
})
