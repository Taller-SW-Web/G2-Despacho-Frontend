import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearPasswordSeguridad } from '@despacho/cliente-api/sesion';

afterEach(() => vi.unstubAllGlobals());
describe('Contraseñas de Seguridad', () => {
  it('solicita recuperación pública WEB y acepta 202 sin cuerpo', async () => {
    const peticion = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', peticion);
    await crearPasswordSeguridad('https://gateway/').recuperar(' cuenta@example.invalid ');
    expect(peticion).toHaveBeenCalledOnce();
    const [url, datos] = peticion.mock.calls[0];
    expect(url).toBe('https://gateway/api/v1/password/recuperar');
    expect(JSON.parse(datos.body)).toEqual({
      correo: 'cuenta@example.invalid',
      canalOrigen: 'WEB',
    });
    expect(datos.headers.Authorization).toBeUndefined();
    expect(datos.credentials).toBe('omit');
  });
  it('cambia con token humano y no reintenta un 401 de contraseña incorrecta', async () => {
    const peticion = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ code: 'CREDENCIALES_INVALIDAS' }), { status: 401 }),
      );
    vi.stubGlobal('fetch', peticion);
    await expect(
      crearPasswordSeguridad('').cambiar('humano', 'actual', 'nueva'),
    ).rejects.toMatchObject({
      codigo: 'CREDENCIALES_INVALIDAS',
      estado: 401,
      message: 'La contraseña actual no es correcta.',
    });
    expect(peticion).toHaveBeenCalledOnce();
    expect(peticion.mock.calls[0][1].headers.Authorization).toBe('Bearer humano');
  });
  it('consulta y valida política remota, sin valores inventados', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 200 })));
    await expect(crearPasswordSeguridad('').politica()).rejects.toMatchObject({
      codigo: 'RESPUESTA_INVALIDA',
    });
  });
  it('respeta Retry-After y no reintenta recuperación', async () => {
    const peticion = vi.fn().mockResolvedValue(
      new Response('{"code":"DEMASIADAS_SOLICITUDES"}', {
        status: 429,
        headers: { 'Retry-After': '60' },
      }),
    );
    vi.stubGlobal('fetch', peticion);
    await expect(crearPasswordSeguridad('').recuperar('a@b.pe')).rejects.toMatchObject({
      estado: 429,
      reintentarEn: expect.any(Number),
    });
    expect(peticion).toHaveBeenCalledOnce();
  });
  it('no envía cambio sin sesión', async () => {
    const peticion = vi.fn();
    vi.stubGlobal('fetch', peticion);
    await expect(crearPasswordSeguridad('').cambiar('', 'a', 'b')).rejects.toMatchObject({
      codigo: 'TOKEN_INVALIDO',
    });
    expect(peticion).not.toHaveBeenCalled();
  });
});
