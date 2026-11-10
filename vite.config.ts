import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The React app calls /api/* and Vite forwards those requests to json-server.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
