import { defineConfig } from 'vite';

export default defineConfig({
  base: './',  // relative, so the same build works at user.github.io/repo/ and on a custom domain
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },  // one copy of Three.js, whichever name asks for it
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
