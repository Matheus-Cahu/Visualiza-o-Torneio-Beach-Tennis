import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:3000' } },
  // O build por padrão reescreve `@media (max-width: 640px)` como `@media (width<=640px)`, que celulares mais antigos
  // (Safari/iOS < 16.4, Chrome < 104) não entendem e ignoram: o layout mobile some. Mirar navegadores mais antigos
  // no CSS mantém a sintaxe `max-width`, que todos entendem.
  build: { cssTarget: ['chrome87', 'edge88', 'firefox78', 'safari14'] },
})
