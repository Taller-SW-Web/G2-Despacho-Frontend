import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './pruebas/password',
  workers: 1,
  timeout: 30000,
  reporter: 'list',
  use: { trace: 'off', screenshot: 'off' },
  webServer: [
    {
      command:
        'npm run dev -w @despacho/administrativo -- --host 127.0.0.1 --port 4194 --strictPort',
      url: 'http://127.0.0.1:4194',
      reuseExistingServer: false,
      env: {
        VITE_API_BASE_URL: 'http://127.0.0.1:4194',
        VITE_SEGURIDAD_URL: '',
        VITE_SEGURIDAD_LOCAL: 'false',
        VITE_DEMO_SIN_AUTENTICACION: 'false',
        VITE_MODO_DEMO: 'false',
        VITE_DEV_TOKEN: '',
      },
    },
    {
      command: 'npm run dev -w @despacho/repartidor -- --host 127.0.0.1 --port 4195 --strictPort',
      url: 'http://127.0.0.1:4195',
      reuseExistingServer: false,
      env: {
        VITE_API_BASE_URL: 'http://127.0.0.1:4195',
        VITE_SEGURIDAD_URL: '',
        VITE_SEGURIDAD_LOCAL: 'false',
        VITE_DEMO_SIN_AUTENTICACION: 'false',
        VITE_MODO_DEMO: 'false',
        VITE_DEV_TOKEN: '',
      },
    },
  ],
});
