import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/security/**/*.test.ts'],
    setupFiles: ['./tests/security/require-emulator.ts'],
    restoreMocks: true,
    // Os arquivos de Rules compartilham o mesmo emulador e limpam o Firestore entre testes.
    fileParallelism: false,
  },
})
