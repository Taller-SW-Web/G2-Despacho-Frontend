import { Navigate, useLocation } from 'react-router-dom';
import { FormularioAcceso } from '@despacho/componentes-compartidos';
import { SEGURIDAD_LOCAL, useSesion } from '../sesion/SesionProveedor';
import { MODO_DEMO } from '../config';
import { PasswordDespacho } from '../sesion/PasswordDespacho';

export function PaginaAcceso() {
  const { sesion, gestor } = useSesion();
  const desde = (useLocation().state as { desde?: string } | null)?.desde;
  const destino =
    desde?.startsWith('/repartidor/') && !desde.startsWith('/repartidor/acceso')
      ? desde
      : '/repartidor/ruta';
  const estado = gestor.leer();
  if (sesion) return <Navigate to={destino} replace />;
  return (
    <FormularioAcceso
      titulo="Despacho — Repartidor"
      subtitulo={MODO_DEMO ? 'Demostración · Clave: Ruta2026!' : 'Ingresa para ver tu ruta del día'}
      accionesCuenta={!MODO_DEMO ? <PasswordDespacho /> : undefined}
      local={SEGURIDAD_LOCAL}
      lineasVelocidad
      desafio={estado.desafio}
      aviso={estado.aviso}
      alIngresar={gestor.iniciar}
      alVerificar={gestor.verificar}
      alReenviar={gestor.solicitar}
      alCancelar={() => gestor.cancelarDesafio()}
    />
  );
}
