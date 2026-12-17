// Однофайловый просмотр (для отправки файлом): всё в одном HTML, без отдельных чанков.
import base from './vite.config'
import { defineConfig, mergeConfig } from 'vite'
export default mergeConfig(base, defineConfig({
  build: {
    outDir: process.env.PREVIEW_OUT || 'preview-dist', emptyOutDir: true, assetsInlineLimit: 100_000_000,
    rolldownOptions: { output: { inlineDynamicImports: true } },
  },
}))
