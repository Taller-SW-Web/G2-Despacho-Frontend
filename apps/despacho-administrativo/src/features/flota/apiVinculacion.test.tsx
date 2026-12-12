import { expect, it } from 'vitest';
import { mensajeError, resultadoDesconocido, sinPermiso } from './api';

const rechazo = (status: number, code: string) => ({
  isAxiosError: true,
  response: { status, data: { code, detail: 'SECRETO_INTERNO' } },
});

it.each([
  [409, 'DESP_ERROR_USUARIO_NO_HABILITADO', 'activación'],
  [503, 'DESP_ERROR_SEGURIDAD_NO_DISPONIBLE', 'No se guardó el vínculo'],
  [502, 'DESP_ERROR_RESPUESTA_SEGURIDAD_INVALIDA', 'No se guardó el vínculo'],
] as const)(
  'traduce el rechazo %s/%s sin exponer detalles ni invalidar al gestor',
  (estado, codigo, texto) => {
    const error = rechazo(estado, codigo);
    expect(mensajeError(error, 'vinculacion')).toContain(texto);
    expect(mensajeError(error, 'vinculacion')).not.toContain('SECRETO_INTERNO');
    expect(resultadoDesconocido(error, 'vinculacion')).toBe(false);
    expect(sinPermiso(error)).toBe(false);
  },
);

it('mantiene la recuperación conservadora ante errores desconocidos o de otra operación', () => {
  expect(resultadoDesconocido(rechazo(503, 'OTRO_ERROR'), 'vinculacion')).toBe(true);
  expect(
    resultadoDesconocido(rechazo(500, 'DESP_ERROR_SEGURIDAD_NO_DISPONIBLE'), 'vinculacion'),
  ).toBe(true);
  expect(resultadoDesconocido(rechazo(503, 'DESP_ERROR_SEGURIDAD_NO_DISPONIBLE'), 'registro')).toBe(
    true,
  );
  expect(resultadoDesconocido(new Error('red'), 'vinculacion')).toBe(true);
});
