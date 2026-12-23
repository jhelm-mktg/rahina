import { defineConfig } from 'vite';

// Relative base so the build runs from any folder on any static host.
export default defineConfig({ base: './', server: { port: 5173, strictPort: true } });
