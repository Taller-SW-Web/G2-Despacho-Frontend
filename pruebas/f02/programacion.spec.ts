import { expect, test } from '@playwright/test';
import { iniciarSesionGestor } from '../soporte/sesionGestor';
import {
  disponiblesPrueba,
  paginaPrueba,
  zonasPrueba,
} from '../../apps/despacho-administrativo/src/features/programacion/fixtures.prueba';

// Navegador real y API simulada explícita: no acredita las reglas de los servicios.
test.beforeEach(async ({ page }) => {
  const pagina = structuredClone(paginaPrueba);
  await page.route('**/api/v1/**', async (ruta) => {
    const solicitud = ruta.request();
    const url = new URL(solicitud.url());
    let datos: unknown;
    if (url.pathname === '/api/v1/zonas') datos = zonasPrueba;
    else if (url.pathname.endsWith('/pendientes')) datos = pagina;
    else if (url.pathname.endsWith('/disponibles')) datos = disponiblesPrueba;
    else if (url.pathname.endsWith('/asignacion') && solicitud.method() === 'POST') {
      const id = decodeURIComponent(url.pathname.split('/').at(-2)!);
      datos = {
        idDespacho: id,
        estado: 'ASIGNADO',
        ...solicitud.postDataJSON(),
        posicionSecuencia: 4,
      };
      pagina.contenido = pagina.contenido.filter((d) => d.idDespacho !== id);
      pagina.totalElementos--;
    } else return ruta.fulfill({ status: 404, json: { status: 404 } });
    await ruta.fulfill({ status: 200, json: datos });
  });
});

for (const [ancho, alto] of [
  [1440, 1024],
  [1024, 768],
  [390, 844],
]) {
  test(`cola y modal sin desbordamiento de página a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: alto });
    await iniciarSesionGestor(page, '/programacion');
    await expect(page.getByText('TRK-78900', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /pedido de prueba/i })).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: 'Programación y asignación', exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const tabla = page.getByRole('region', {
      name: 'Tabla desplazable: Cola de despachos pendientes de asignación',
      exact: true,
    });
    if (ancho === 1024) {
      expect(await tabla.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
      await expect(page.getByRole('columnheader', { name: 'Volumen (m³)' })).toBeHidden();
    }
    await page.screenshot({ path: `docs/evidencia/f02/hito4/cola-${ancho}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Asignar', exact: true }).first().click();
    const modal = page.getByRole('dialog');
    await expect(modal.getByRole('radio', { name: 'Juan de la zona', exact: true })).toBeVisible();
    expect(await modal.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
    await modal.getByRole('radio', { name: 'Juan de la zona', exact: true }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(modal.getByRole('radio', { name: 'Ana de otra zona', exact: true })).toBeChecked();
    const candidata = modal.getByRole('radio', { name: 'Ana de otra zona', exact: true });
    await expect(candidata.getByRole('progressbar', { name: 'Peso', exact: true })).toHaveAttribute(
      'aria-valuetext',
      /Proyección: 162 \/ 200 kg/,
    );
    await expect(candidata.getByText('F02-000', { exact: true })).toBeVisible();
    expect(
      await modal
        .getByRole('radio', { name: 'Ana de otra zona', exact: true })
        .evaluate((n) => getComputedStyle(n).outlineColor),
    ).toBe('rgb(67, 97, 238)');
    await page.screenshot({ path: `docs/evidencia/f02/hito4/asignacion-${ancho}.png` });
    await page.keyboard.press('Escape');
    await expect(modal).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Asignar', exact: true }).first()).toBeFocused();
  });
}

test('la cola vacía solo permite consultar y no ofrece pedidos de prueba', async ({ page }) => {
  const simulaciones: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/simulaciones')) simulaciones.push(r.url());
  });
  await page.route('**/api/v1/despachos/pendientes*', (ruta) =>
    ruta.fulfill({
      json: { ...paginaPrueba, contenido: [], totalElementos: 0, totalPaginas: 0 },
    }),
  );
  await iniciarSesionGestor(page, '/programacion');
  await expect(
    page.getByRole('heading', { name: 'No hay despachos pendientes de asignación', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /pedido de prueba/i })).toHaveCount(0);
  await page.getByRole('button', { name: 'Reintentar consulta', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'No hay despachos pendientes de asignación', exact: true }),
  ).toBeVisible();
  expect(simulaciones).toHaveLength(0);
});

test('asigna un despacho recibido sin generar pedidos de prueba', async ({ page }) => {
  await iniciarSesionGestor(page, '/programacion');
  await expect(page.getByText('TRK-78900', { exact: true })).toBeVisible();
  const simulaciones: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/simulaciones')) simulaciones.push(r.url());
  });
  await expect(page.getByRole('button', { name: /pedido de prueba/i })).toHaveCount(0);
  const fila = page.getByRole('row').filter({ hasText: 'TRK-78900' });
  await fila.getByRole('button', { name: 'Asignar', exact: true }).click();
  await page.getByRole('radio', { name: 'Juan de la zona', exact: true }).click();
  await page.getByRole('button', { name: 'Confirmar asignación', exact: true }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByText('TRK-78900', { exact: true })).not.toBeVisible();
  await expect(page.getByText(/asignado a Juan de la zona/)).toBeVisible();
  expect(simulaciones).toHaveLength(0);
});
