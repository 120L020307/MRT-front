import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    rollupOptions: { input: { main: 'index.html', planning: 'planning.html', foundation: 'foundation.html', chapter5: 'chapter5.html', taskEditor: 'task-editor.html' } }
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api/task-editor': { target: 'http://127.0.0.1:5198', changeOrigin: true },
      '/api': {
        target: 'http://127.0.0.1:5199',
        changeOrigin: true
      }
    }
  }
});
