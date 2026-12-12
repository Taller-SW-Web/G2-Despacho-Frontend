import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MantineProvider } from '@mantine/core';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { tema } from '@despacho/componentes-compartidos';
import { PaginaJornadas } from './PaginaJornadas';
import { idsPrueba, jornadaPrueba, monitoreoPrueba } from './fixtures.prueba';
import { falloPrueba, repartidorPrueba, furgonetaPrueba } from '../flota/fixtures.prueba';

const { obtener, crear } = vi.hoisted(() => ({ obtener: vi.fn(), crear: vi.fn() }));
vi.mock('../../cliente/useClienteApi', () => {
  const cliente = { get: obtener, post: crear };
  return { useClienteApi: () => cliente };
});
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
Element.prototype.scrollIntoView = vi.fn();
function montar(consulta = '') {
  return render(
    <MantineProvider theme={tema} env="test">
      <MemoryRouter initialEntries={['/jornadas' + consulta]}>
        <PaginaJornadas />
      </MemoryRouter>
    </MantineProvider>,
  );
}
const pagina = (contenido: unknown[]) => ({
  contenido,
  pagina: 1,
  tamanoPagina: 100,
  totalElementos: contenido.length,
  totalPaginas: contenido.length ? 1 : 0,
});
beforeEach(() => {
  obtener.mockReset();
  crear.mockReset();
  obtener.mockImplementation(async (ruta: string) => ({
    data:
      ruta === '/api/v1/flota/monitoreo'
        ? structuredClone(monitoreoPrueba)
        : ruta === '/api/v1/repartidores'
          ? pagina([
              {
                ...repartidorPrueba,
                idRepartidor: idsPrueba.repartidor,
                estadoVinculacion: 'VINCULADO',
              },
            ])
          : ruta === '/api/v1/furgonetas'
            ? pagina([{ ...furgonetaPrueba, idFurgoneta: idsPrueba.furgoneta }])
            : ruta === '/api/v1/zonas'
              ? pagina([{ id: idsPrueba.zona, nombre: 'Zona Prueba', estado: 'ACTIVO' }])
              : { ...jornadaPrueba, despachos: [] },
  }));
});

it('presenta KPI del servidor y las tres métricas, y envía filtros de URL', async () => {
  montar('?fecha=2026-10-17&estadoOperativo=DISPONIBLE');
  await screen.findByText('Ana Jornada Prueba');
  expect(screen.getByRole('button', { name: 'Disponibles: 1' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getAllByRole('progressbar')).toHaveLength(3);
  expect(obtener.mock.calls[0][1].params.get('fecha')).toBe('2026-10-17');
});
it('no consulta con URL inválida ni habilita mutaciones', async () => {
  montar('?pagina=0');
  expect(await screen.findByText('Revisa los filtros')).toBeVisible();
  expect(obtener).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Abrir jornada' })).toBeDisabled();
});
it('conserva datos ante caída, bloquea acciones y recupera con consulta confirmada', async () => {
  const usuario = userEvent.setup();
  montar();
  await screen.findByText('Ana Jornada Prueba');
  obtener.mockRejectedValueOnce(falloPrueba(503));
  await usuario.click(screen.getByRole('button', { name: 'Actualizar' }));
  expect(await screen.findByText('Datos desactualizados')).toBeVisible();
  expect(screen.getByText('Ana Jornada Prueba')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Abrir jornada' })).toBeDisabled();
  await usuario.click(screen.getByRole('button', { name: 'Actualizar datos' }));
  await waitFor(() => expect(screen.queryByText('Datos desactualizados')).not.toBeInTheDocument());
  expect(screen.getByRole('button', { name: 'Abrir jornada' })).toBeEnabled();
});
it('retira los datos y formularios cuando el servidor deniega acceso', async () => {
  const usuario = userEvent.setup();
  montar();
  await screen.findByText('Ana Jornada Prueba');
  obtener.mockRejectedValueOnce(falloPrueba(403));
  await usuario.click(screen.getByRole('button', { name: 'Actualizar' }));
  await waitFor(() => expect(screen.queryByText('Ana Jornada Prueba')).not.toBeInTheDocument());
  expect(screen.queryByRole('button', { name: 'Abrir jornada' })).not.toBeInTheDocument();
});
it('abre jornada usando catálogos reales del contrato y conserva el resultado incierto sin reenviar', async () => {
  const usuario = userEvent.setup();
  montar();
  await screen.findByText('Ana Jornada Prueba');
  await usuario.click(screen.getByRole('button', { name: 'Abrir jornada' }));
  const dialogo = await screen.findByRole('dialog', { name: 'Abrir jornada' });
  await waitFor(
    () => expect(within(dialogo).getByRole('combobox', { name: /^Repartidor/ })).toBeEnabled(),
    { timeout: 5000 },
  );
  for (const [nombre, etiqueta] of [
    ['Repartidor', `${repartidorPrueba.nombres} ${repartidorPrueba.apellidos}`],
    ['Vehículo', furgonetaPrueba.placa],
    ['Zona', 'Zona Prueba'],
  ]) {
    await usuario.click(within(dialogo).getByRole('combobox', { name: new RegExp(`^${nombre}`) }));
    await usuario.click(screen.getByRole('option', { name: etiqueta }));
  }
  crear.mockRejectedValueOnce(falloPrueba(503));
  await usuario.click(within(dialogo).getByRole('button', { name: 'Abrir jornada' }));
  expect(await within(dialogo).findByText(/No pudimos confirmar el resultado/)).toBeVisible();
  expect(crear).toHaveBeenCalledExactlyOnceWith('/api/v1/jornadas', {
    idRepartidor: idsPrueba.repartidor,
    idFurgoneta: idsPrueba.furgoneta,
    idZona: idsPrueba.zona,
    fecha: '2026-10-17',
  });
  expect(within(dialogo).getByRole('button', { name: 'Abrir jornada' })).toBeDisabled();
});
it('un cierre rechazado conserva jornada y muestra el conflicto sin inventar éxito', async () => {
  const usuario = userEvent.setup();
  montar();
  await screen.findByText('Ana Jornada Prueba');
  await usuario.click(screen.getByRole('button', { name: 'Cerrar jornada de Ana Jornada Prueba' }));
  const dialogo = await screen.findByRole('dialog', { name: 'Cerrar jornada' });
  crear.mockRejectedValueOnce(falloPrueba(409));
  await usuario.click(within(dialogo).getByRole('button', { name: 'Cerrar jornada' }));
  expect(await within(dialogo).findByText(/El recurso cambió/)).toBeVisible();
  expect(screen.getByText('Ana Jornada Prueba')).toBeVisible();
  expect(crear).toHaveBeenCalledExactlyOnceWith(`/api/v1/jornadas/${idsPrueba.jornada}/cierre`);
});
it('ES-F03-09: regulariza una jornada anterior con pendientes tras confirmar y refresca el monitoreo', async () => {
  const usuario = userEvent.setup();
  const anterior = {
    idJornada: idsPrueba.jornada,
    fecha: '2026-10-16',
    nombreRepartidor: 'Ana Jornada Prueba',
    placa: 'TEST-01',
    pendientes: true,
  };
  const base = obtener.getMockImplementation()!;
  obtener.mockImplementation(async (ruta: string, opciones?: unknown) =>
    ruta === '/api/v1/flota/monitoreo'
      ? { data: { ...structuredClone(monitoreoPrueba), jornadasAnterioresActivas: [anterior] } }
      : base(ruta, opciones),
  );
  crear.mockResolvedValueOnce({
    data: {
      ...jornadaPrueba,
      fecha: anterior.fecha,
      estado: 'CERRADA',
      cerradaEn: '2026-10-17T15:41:00Z',
    },
  });
  montar();
  const aviso = await screen.findByRole('region', { name: 'Jornadas anteriores sin cerrar' });
  expect(
    within(aviso).queryByRole('button', { name: /^Cerrar jornada anterior/ }),
  ).not.toBeInTheDocument();
  await usuario.click(
    within(aviso).getByRole('button', {
      name: 'Regularizar y cerrar jornada anterior de Ana Jornada Prueba del 16/10/2026',
    }),
  );
  const dialogo = await screen.findByRole('dialog', { name: 'Regularizar jornada' });
  expect(within(dialogo).getByText(/pasan a Fallido como No intentado/)).toBeVisible();
  expect(crear).not.toHaveBeenCalled();
  const consultasPrevias = obtener.mock.calls.filter(
    ([r]) => r === '/api/v1/flota/monitoreo',
  ).length;
  await usuario.click(within(dialogo).getByRole('button', { name: 'Regularizar y cerrar' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog', { name: 'Regularizar jornada' })).not.toBeInTheDocument(),
  );
  expect(crear).toHaveBeenCalledExactlyOnceWith(
    `/api/v1/jornadas/${idsPrueba.jornada}/regularizacion`,
  );
  await waitFor(() =>
    expect(
      obtener.mock.calls.filter(([r]) => r === '/api/v1/flota/monitoreo').length,
    ).toBeGreaterThan(consultasPrevias),
  );
});
it('consulta el detalle de la jornada seleccionada y muestra su zona y remanentes', async () => {
  const usuario = userEvent.setup();
  montar();
  await screen.findByText('Ana Jornada Prueba');
  await usuario.click(screen.getByRole('button', { name: 'Ver jornada de Ana Jornada Prueba' }));
  const dialogo = await screen.findByRole('dialog', { name: 'Detalle de jornada' });
  expect(await within(dialogo).findByText(/Remanente: 400 kg/)).toBeVisible();
  expect(
    obtener.mock.calls.some(([ruta]) => ruta === `/api/v1/jornadas/${idsPrueba.jornada}`),
  ).toBe(true);
});
it('sin conexión comunica la causa y bloquea nuevas aperturas sin encolar comandos', async () => {
  montar();
  await screen.findByText('Ana Jornada Prueba');
  act(() => window.dispatchEvent(new Event('offline')));
  expect(screen.getByText('Sin conexión')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Abrir jornada' })).toBeDisabled();
  expect(crear).not.toHaveBeenCalled();
});

it('retira detalle y métricas al cambiar sesión y descarta la consulta anterior aunque ignore cancelación', async () => {
  const usuario = userEvent.setup();
  let resolverAnterior!: (valor: unknown) => void;
  montar();
  await screen.findByText('Ana Jornada Prueba');
  await usuario.click(screen.getByRole('button', { name: 'Ver jornada de Ana Jornada Prueba' }));
  await screen.findByRole('dialog', { name: 'Detalle de jornada' });
  obtener.mockImplementationOnce(
    () =>
      new Promise((resolver) => {
        resolverAnterior = resolver;
      }),
  );
  act(() => window.dispatchEvent(new Event('despacho:sesion')));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByText('Ana Jornada Prueba')).not.toBeInTheDocument();
  expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  const signal = obtener.mock.calls.at(-1)![1].signal as AbortSignal;
  obtener.mockResolvedValue({
    data: {
      ...monitoreoPrueba,
      contenido: [],
      totalElementos: 0,
      totalPaginas: 0,
      resumen: { disponible: 0, enRuta: 0, saturado: 0, fueraDeTurno: 0 },
    },
  });
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'despacho.token' })));
  expect(signal.aborted).toBe(true);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Abrir jornada' })).toBeEnabled());
  await act(async () => resolverAnterior({ data: monitoreoPrueba }));
  expect(screen.queryByText('Ana Jornada Prueba')).not.toBeInTheDocument();
});
