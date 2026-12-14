import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' makes the built files use relative paths, so the same build works at
// https://kahlen2008.github.io/gradetracker/ (GitHub Pages) and locally.
export default defineConfig({
  plugins: [react()],
  base: './',
});
