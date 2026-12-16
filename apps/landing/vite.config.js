import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // yarn dev には Pages Functions がないので、API は公開中のサイトから読む。
    // 本番のデータを変えないよう、読み取り（GET）以外は通さない
    proxy: {
      '/api': {
        target: 'https://hibana.pages.dev',
        changeOrigin: true,
        bypass: (req, res) => {
          if (req.method === 'GET') return undefined
          res.statusCode = 405
          res.end()
          return false
        },
      },
    },
  },
})
