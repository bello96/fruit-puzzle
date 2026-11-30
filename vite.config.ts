/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const REACT = /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        // React in a file of its own: it changes far less often than the game, so browsers keep it cached.
        codeSplitting: { groups: [{ name: 'react', test: REACT }] },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
