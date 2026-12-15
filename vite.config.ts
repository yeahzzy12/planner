import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // PWA: 휴대폰 "홈 화면에 추가" 시 앱처럼 전체 화면으로 열린다
    VitePWA({
      registerType: 'autoUpdate', // 새 버전을 배포하면 다음 실행 때 자동으로 바뀐다
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon-180x180.png', 'push-sw.js'],
      manifest: {
        name: '플래너',
        short_name: '플래너',
        description: '할일 · 습관 · 목표 · 달력 · 데일리',
        lang: 'ko',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f7f7f5',
        theme_color: '#ffffff',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 앱 화면(파일)만 저장한다. 데이터(Supabase)는 항상 서버에서 받는다.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        // 휴대폰 알림 받기·누르기 처리
        importScripts: ['push-sw.js'],
      },
    }),
  ],
})
