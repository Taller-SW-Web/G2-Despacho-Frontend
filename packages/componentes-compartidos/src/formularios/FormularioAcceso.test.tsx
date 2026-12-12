import { render, screen } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { expect, it, vi } from 'vitest';
import { FormularioAcceso } from './FormularioAcceso';

it('un desafío nuevo usa la hora actual aunque la pantalla de ingreso lleve abierta varios minutos', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-05T17:00:00Z'));
  const acciones = {
    titulo: 'Despacho',
    subtitulo: 'Acceso',
    alIngresar: vi.fn(async () => {}),
    alVerificar: vi.fn(async () => {}),
    alReenviar: vi.fn(async () => {}),
    alCancelar: vi.fn(),
    accionesCuenta: <button type="button">Olvidé mi contraseña</button>,
  };
  const { rerender, unmount } = render(
    <MantineProvider env="test">
      <FormularioAcceso {...acciones} desafio={null} />
    </MantineProvider>,
  );
  try {
    expect(screen.getByRole('img', { name: 'Inka Athletics' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Olvidé mi contraseña' })).toBeVisible();
    vi.setSystemTime(new Date('2026-11-05T17:10:00Z'));
    const desafio = {
      venceEn: Date.now() + 300000,
      codigoVenceEn: Date.now() + 300000,
      destino: 'g****r@example.test',
      intentos: 3,
      reenviarEn: 0,
    };
    rerender(
      <MantineProvider env="test">
        <FormularioAcceso {...acciones} desafio={desafio} />
      </MantineProvider>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Vence en 5:00.');
    expect(screen.getByRole('status')).not.toHaveTextContent('15:00');
    expect(screen.queryByRole('button', { name: 'Olvidé mi contraseña' })).not.toBeInTheDocument();
  } finally {
    unmount();
    vi.useRealTimers();
  }
});
