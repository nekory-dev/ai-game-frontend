import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 게임 화면(index.html)과 관리자 화면(admin/index.html)은 별도 진입점이며 번들이 섞이지 않는다. 관리자 번들 이름은 admin- 으로 시작
  build: {
    rollupOptions: {
      input: { main: resolve(__dirname, 'index.html'), admin: resolve(__dirname, 'admin/index.html') },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    hmr: process.env.DISABLE_HMR !== 'true',
    // 백엔드(ai-game-backend) 소유 /api 경로만 프록시
    // '/api' 접두사 전체 프록시 금지: 프런트 소스 폴더 api/ (api/client.ts)도 /api 아래로 서빙되므로 프록시하면 안 됨
    // 패턴은 쿼리스트링 포함 URL 에 매칭되므로 [/?] 로 경계 처리
    proxy: {
      '^/api/(auth|game|gemini|health|saves|vectors|admin|credits|payments|ui|legal)([/?]|$)': process.env.BACKEND_URL || 'http://localhost:3001',
    },
  },
})
