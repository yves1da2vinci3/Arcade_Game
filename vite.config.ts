import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { roomServer } from './server/plugin.ts'

export default defineConfig({
  // roomServer : serveur de salle (Socket.io) branché sur le serveur de Vite, en dev comme en preview.
  plugins: [react(), roomServer()],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 5173 },
  // Le bloc Three.js (~940 kB) est chargé à la demande par les écrans 3D.
  build: { chunkSizeWarningLimit: 1100 },
})
