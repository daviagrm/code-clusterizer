import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Em desenvolvimento, /api é repassado para a API FastAPI (sem precisar de CORS).
export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1000, // ECharts sozinho já passa dos 500 kB padrão
  },
  server: {
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
})
