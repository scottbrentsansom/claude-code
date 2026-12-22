import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build works under any sub-path.
  base: './',
  server: {
    // Files on the Windows drive (/mnt/c) don't send change events to WSL,
    // so poll for changes to keep hot reload working.
    watch: { usePolling: true },
  },
})
