import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  // Relative asset paths so the build works under any sub-path,
  // e.g. GitHub Pages at /claude-code/.
  base: './',
  server: {
    // Files on the Windows drive (/mnt/c) don't send change events to WSL,
    // so poll for changes to keep hot reload working.
    watch: { usePolling: true },
  },
})
