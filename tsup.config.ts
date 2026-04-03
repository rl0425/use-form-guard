import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  external: ['react'],
  sourcemap: true,
  minify: true,
  treeshake: true,
  splitting: false,
  // Target ES2017+ for broad compatibility while keeping bundle small
  target: 'es2017',
})
