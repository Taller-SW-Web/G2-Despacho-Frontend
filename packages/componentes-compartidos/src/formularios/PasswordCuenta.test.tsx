import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PasswordCuenta } from './PasswordCuenta';

afterEach(cleanup);
const reglas = {
  longitudMinima: 12,
  historial: 5,
  requiereMayuscula: true,
  requiereMinuscula: true,
  requiereDigito: true,
  requiereCaracterEspecial: true,
};
it('muestra confirmación neutral y deriva el restablecimiento al correo de G7', async () => {
  const recuperar = vi.fn().mockResolvedValue(undefined);
  render(
    <MantineProvider>
      <PasswordCuenta politica={async () => reglas} recuperar={recuperar} />
    </MantineProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Olvidé mi contraseña' }));
  fireEvent.change(await screen.findByLabelText('Correo'), {
    target: { value: 'a@example.invalid' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Solicitar enlace' }));
  expect(await screen.findByRole('status')).toHaveTextContent(
    'Si la cuenta permite la recuperación',
  );
  expect(recuperar).toHaveBeenCalledOnce();
  expect(screen.queryByLabelText('Nueva contraseña')).not.toBeInTheDocument();
});
it('conserva la sesión ante contraseña incorrecta y limpia los secretos', async () => {
  const cambiar = vi.fn().mockRejectedValue(new Error('La contraseña actual no es correcta.'));
  render(
    <MantineProvider>
      <PasswordCuenta politica={async () => reglas} recuperar={vi.fn()} cambiar={cambiar} />
    </MantineProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
  await screen.findByText(/Mínimo 12 caracteres/);
  fireEvent.change(screen.getByLabelText('Contraseña actual'), { target: { value: 'anterior' } });
  fireEvent.change(screen.getByLabelText('Nueva contraseña'), { target: { value: 'nueva' } });
  fireEvent.change(screen.getByLabelText('Confirmar nueva contraseña'), {
    target: { value: 'nueva' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'La contraseña actual no es correcta.',
  );
  await waitFor(() => expect(screen.getByLabelText('Contraseña actual')).toHaveValue(''));
  expect(cambiar).toHaveBeenCalledOnce();
});

it('ofrece una acción accesible compacta sin consultar la política hasta abrir', async () => {
  const politica = vi.fn(async () => reglas);
  render(
    <MantineProvider>
      <PasswordCuenta enCabecera politica={politica} recuperar={vi.fn()} cambiar={vi.fn()} />
    </MantineProvider>,
  );
  const boton = screen.getByRole('button', { name: 'Cambiar contraseña' });
  expect(boton).toHaveAttribute('title', 'Cambiar contraseña');
  expect(politica).not.toHaveBeenCalled();
  fireEvent.click(boton);
  await screen.findByText(/Mínimo 12 caracteres/);
  expect(politica).toHaveBeenCalledOnce();
});
