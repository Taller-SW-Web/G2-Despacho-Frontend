import { PasswordCuenta } from '@despacho/componentes-compartidos';
import { crearPasswordSeguridad, ErrorSesion } from '@despacho/cliente-api/sesion';
import { useSesion } from './SesionProveedor';
import { URL_SEGURIDAD } from '../config';

const api = crearPasswordSeguridad(URL_SEGURIDAD);
export function PasswordDespacho({ cambio = false }: { cambio?: boolean }) {
  const { gestor } = useSesion();
  return (
    <PasswordCuenta
      politica={api.politica}
      recuperar={api.recuperar}
      cambiar={
        cambio
          ? async (actual, nueva) => {
              const token = await gestor.prepararToken();
              if (!token) throw new ErrorSesion('TOKEN_INVALIDO', 'Vuelve a iniciar sesión.', 401);
              await api.cambiar(token, actual, nueva);
            }
          : undefined
      }
    />
  );
}
