import { test, expect } from '@playwright/test';

for (const app of [
  { nombre: 'administrativo', url: 'http://127.0.0.1:4194/acceso' },
  { nombre: 'repartidor', url: 'http://127.0.0.1:4195/repartidor/acceso' },
])
  for (const ancho of [390, 1024, 1440]) {
    test(`${app.nombre}: recuperación sin enumerar cuentas a ${ancho}px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 844 });
      let solicitudes = 0;
      await page.route('**/api/v1/password/recuperar', async (ruta) => {
        solicitudes++;
        expect(ruta.request().postDataJSON()).toEqual({
          correo: 'ficticio@example.invalid',
          canalOrigen: 'WEB',
        });
        expect(ruta.request().headers().authorization).toBeUndefined();
        await ruta.fulfill({ status: 202, body: '' });
      });
      await page.goto(app.url);
      if (ancho === 390)
        await page.screenshot({ path: test.info().outputPath('acceso-movil.png'), fullPage: true });
      await page.getByRole('button', { name: 'Olvidé mi contraseña' }).click();
      await page.getByLabel('Correo', { exact: true }).last().fill('ficticio@example.invalid');
      await page.getByRole('button', { name: 'Solicitar enlace' }).click();
      await expect(page.getByRole('status')).toContainText('Si la cuenta permite la recuperación');
      expect(solicitudes).toBe(1);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      ).toBe(true);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    });
  }
