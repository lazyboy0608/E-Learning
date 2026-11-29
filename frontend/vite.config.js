import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isProduction = mode === 'production'

  return {
    plugins: [
      react(),
      tailwindcss(),
      babel({ presets: [reactCompilerPreset()] }),
    ],

    // Production Hardening (Vite 8 / Rolldown + Oxc):
    // Ngăn chặn lộ Source Map & mã nguồn khi triển khai lên Internet
    build: {
      sourcemap: false,
      minify: true,
      chunkSizeWarningLimit: 1000,
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
                return 'vendor-react'
              }
              if (id.includes('recharts')) {
                return 'vendor-charts'
              }
              return 'vendor-core'
            }
          },
          entryFileNames: 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash].[ext]',
        },
      },
    },

    oxc: isProduction
      ? {
          drop: ['console', 'debugger'],
        }
      : undefined,
  }
})
