import { defineConfig } from 'vite'
import {viteSingleFile } from 'vite-plugin-singlefile'

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  plugins: [viteSingleFile()],
  build: {
    outDir: './dist-gas',
    emptyOutDir: true,
    assetsInlineLimit: 100000000
  }
})
