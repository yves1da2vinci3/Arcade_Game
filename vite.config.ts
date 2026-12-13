import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { host: true, port: 5173 },
  // Le bloc Three.js (~940 kB) est chargé à la demande par les écrans 3D.
  build: { chunkSizeWarningLimit: 1100 },
})
