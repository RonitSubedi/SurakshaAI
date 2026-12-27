import os from 'os';
import path from 'path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 60000,
    hookTimeout: 60000,
    env: {
      NODE_ENV: 'test',
      PRIVATE_STORAGE_DIR: path.join(os.tmpdir(), 'surakshaai-vitest-storage'),
      // Ignore developer SMTP settings so password-reset tests use the in-app code.
      SMTP_HOST: '',
      SMTP_USER: '',
      SMTP_PASSWORD: '',
    },
  },
});
