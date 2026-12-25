import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { roomServer } from './server/plugin.ts'

export default defineConfig({
  // roomServer : serveur de salle (Socket.io) branché sur le serveur de Vite, en dev comme en preview.
  plugins: [react(), roomServer()],
  server: { host: true, port: Number(process.env.PORT) || 5173, watch: { ignored: ['**/data/salles.json*'] } },
  // Coolify / Docker : PORT injecté ; en local → 5173
  preview: {
    host: true,
    port: Number(process.env.PORT) || 5173,
    // Coolify reverse-proxy : Host = domaine public
    allowedHosts: true,
  },
  // Le bloc Three.js (~940 kB) est chargé à la demande par les écrans 3D.
  build: { chunkSizeWarningLimit: 1100 },
  // Pré-bundle Three.js dès le démarrage : sinon Vite le découvre au premier écran 3D chargé à la demande,
  // ré-optimise en cours de route et les modules déjà demandés répondent 504 (Outdated Optimize Dep).
  optimizeDeps: {
    include: ['three', '@react-three/fiber', '@react-three/drei', '@react-three/postprocessing', 'postprocessing'],
  },
})
