import { expect, test, type Page } from '@playwright/test';
import { iniciarSesionGestor } from '../soporte/sesionGestor';

const politica = {
  longitudMinima: 12,
  historial: 5,
  requiereMayuscula: true,
  requiereMinuscula: true,
  requiereDigito: true,
  requiereCaracterEspecial: true,
};

async function completarCambio(page: Page) {
  const dialogo = page.getByRole('dialog', { name: 'Cambiar contraseña' });
  await dialogo.getByLabel('Contraseña actual', { exact: true }).fill('ClaveAnterior123!');
  await dialogo.getByLabel('Nueva contraseña', { exact: true }).fill('ClaveSiguiente456!');
  await dialogo
    .getByLabel('Confirmar nueva contraseña', { exact: true })
    .fill('ClaveSiguiente456!');
  await dialogo.getByRole('button', { name: 'Guardar contraseña' }).click();
}

async function abrirCambio(page: Page, app: 'administrativo' | 'repartidor') {
  if (app === 'administrativo') {
    await expect(page.getByRole('button', { name: 'Cambiar contraseña', exact: true })).toHaveCount(
      0,
    );
    await page.getByRole('button', { name: /Menú de usuario:/ }).click();
    await expect(page.getByRole('menuitem', { name: 'Cerrar sesión', exact: true })).toBeVisible();
    if (page.viewportSize()?.width === 390) {
      await expect(page.getByRole('menu')).toHaveCSS('opacity', '1');
      await page.screenshot({ path: test.info().outputPath('menu-usuario-movil.png') });
    }
    await page.getByRole('menuitem', { name: 'Cambiar contraseña', exact: true }).click();
    await expect(page.getByRole('menu')).toBeHidden();
  } else {
    await page.getByRole('button', { name: 'Cambiar contraseña', exact: true }).click();
  }
}

// Solo APIs interceptadas y sesiones sintéticas: no modifica cuentas de Seguridad.
for (const app of ['administrativo', 'repartidor'] as const) {
  for (const ancho of [390, 1024, 1440]) {
    test(`${app}: cambio conserva sesión y distingue token inválido a ${ancho}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: ancho, height: 844 });
      const origen = app === 'administrativo' ? 'http://127.0.0.1:4194' : 'http://127.0.0.1:4195';
      const destino = app === 'administrativo' ? '/zonas' : '/repartidor/ruta';
      let cambios = 0;
      const renovaciones: string[] = [];
      page.on('request', (peticion) => {
        if (/\/auth\/(refresh|refrescar)/.test(peticion.url())) renovaciones.push(peticion.url());
      });
      await page.route('**/api/v1/**', async (ruta) => {
        const recurso = new URL(ruta.request().url()).pathname;
        if (recurso === '/api/v1/password/politica') return ruta.fulfill({ json: politica });
        if (recurso === '/api/v1/password/cambiar') {
          cambios++;
          expect(ruta.request().headers().authorization).toMatch(/^Bearer /);
          expect(ruta.request().postDataJSON()).toEqual({
            contrasenaActual: 'ClaveAnterior123!',
            nuevaContrasena: 'ClaveSiguiente456!',
          });
          if (cambios === 1)
            return ruta.fulfill({ status: 401, json: { code: 'CREDENCIALES_INVALIDAS' } });
          if (cambios === 2) return ruta.fulfill({ status: 204, body: '' });
          return ruta.fulfill({ status: 401, json: { code: 'TOKEN_INVALIDO' } });
        }
        if (recurso === '/api/v1/repartidor/mi-ruta')
          return ruta.fulfill({
            json: {
              idJornada: null,
              fecha: '2026-12-11',
              estadoOperativo: 'FUERA_DE_TURNO',
              despachos: [],
            },
          });
        if (recurso === '/api/v1/repartidor/pendientes-regularizacion')
          return ruta.fulfill({ json: [] });
        if (recurso === '/api/v1/distritos') return ruta.fulfill({ json: [] });
        if (recurso === '/api/v1/zonas')
          return ruta.fulfill({
            json: {
              contenido: [],
              pagina: 1,
              tamanoPagina: 50,
              totalElementos: 0,
              totalPaginas: 0,
            },
          });
        return ruta.fulfill({ status: 503, json: { code: 'DOBLE_NO_CONFIGURADO' } });
      });

      if (app === 'administrativo') {
        await iniciarSesionGestor(page, origen + destino);
      } else {
        await page.route('**/api/v1/auth/login', async (ruta) => {
          const usuario = {
            id: '00000000-0000-4000-8000-000000000088',
            nombreCompleto: 'Repartidor de prueba',
            correo: 'repartidor@example.test',
            roles: [],
          };
          const codificar = (dato: unknown) =>
            Buffer.from(JSON.stringify(dato)).toString('base64url');
          const token = `${codificar({ alg: 'RS256' })}.${codificar({ sub: usuario.id, exp: Math.floor(Date.now() / 1000) + 900 })}.firma-simulada`;
          return ruta.fulfill({
            json: {
              accessToken: token,
              refreshToken: 'refresco-simulado',
              tokenType: 'Bearer',
              expiresIn: 900,
              usuario,
            },
          });
        });
        await page.goto(origen + destino);
        await page
          .getByLabel('Correo electrónico', { exact: true })
          .fill('repartidor@example.test');
        await page.getByLabel('Contraseña', { exact: true }).fill('ClaveSoloParaPruebas!');
        await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
        await expect(page).toHaveURL(origen + destino);
        await expect(
          page.getByText('No tienes una jornada activa para hoy.', { exact: false }),
        ).toBeVisible();
      }

      await abrirCambio(page, app);
      await expect(page.getByText(/Mínimo 12 caracteres/)).toBeVisible();
      await completarCambio(page);
      const dialogo = page.getByRole('dialog', { name: 'Cambiar contraseña' });
      await expect(dialogo.getByRole('alert')).toContainText(
        'La contraseña actual no es correcta.',
      );
      await expect(dialogo.getByLabel('Contraseña actual', { exact: true })).toHaveValue('');
      await expect(dialogo.getByLabel('Nueva contraseña', { exact: true })).toHaveValue('');
      await expect(dialogo.getByLabel('Confirmar nueva contraseña', { exact: true })).toHaveValue(
        '',
      );
      await expect(page).toHaveURL(origen + destino);
      expect(cambios).toBe(1);
      expect(renovaciones).toHaveLength(0);
      await completarCambio(page);
      await expect(dialogo.getByRole('status')).toContainText('Tu sesión actual se conserva.');
      await expect(page).toHaveURL(origen + destino);
      expect(cambios).toBe(2);
      await page.keyboard.press('Escape');
      await expect(dialogo).toBeHidden();
      if (app === 'administrativo')
        await expect(page.getByRole('button', { name: /Menú de usuario:/ })).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      if (ancho === 390)
        await page.screenshot({ path: test.info().outputPath('sesion-movil.png'), fullPage: true });
      if (app === 'repartidor') {
        await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
        await expect(page.getByRole('dialog', { name: '¿Cerrar sesión?' })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(origen + destino);
      }
      await abrirCambio(page, app);
      await expect(page.getByText(/Mínimo 12 caracteres/)).toBeVisible();
      await completarCambio(page);
      await expect(page).toHaveURL(
        origen + (app === 'administrativo' ? '/acceso' : '/repartidor/acceso'),
      );
      await expect(dialogo).toBeHidden();
      expect(cambios).toBe(3);
      expect(renovaciones).toHaveLength(0);
    });
  }
}
