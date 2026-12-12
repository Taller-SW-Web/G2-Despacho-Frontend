import { PasswordCuenta } from '@despacho/componentes-compartidos';
import { crearPasswordSeguridad, ErrorSesion } from '@despacho/cliente-api/sesion';
import { useSesion } from './SesionProveedor';
import type { ReactNode } from 'react';

const api = crearPasswordSeguridad(
  import.meta.env.VITE_SEGURIDAD_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    'http://localhost:8080',
);
export function PasswordDespacho({
  cambio = false,
  children,
}: {
  cambio?: boolean;
  children?: (abrir: () => void) => ReactNode;
}) {
  const { gestor } = useSesion();
  return (
    <PasswordCuenta
      politica={api.politica}
      recuperar={api.recuperar}
      cambiar={
        cambio
          ? async (actual, nueva) => {
              try {
                const token = await gestor.prepararToken();
                if (!token)
                  throw new ErrorSesion('TOKEN_INVALIDO', 'Vuelve a iniciar sesión.', 401);
                await api.cambiar(token, actual, nueva);
              } catch (error) {
                if (error instanceof ErrorSesion && error.codigo === 'TOKEN_INVALIDO')
                  gestor.invalidar();
                throw error;
              }
            }
          : undefined
      }
    >
      {children}
    </PasswordCuenta>
  );
}
