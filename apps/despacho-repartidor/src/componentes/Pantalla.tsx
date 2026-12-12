import { useState, type ReactNode } from 'react';
import { ActionIcon, Button, Group, Skeleton, Stack } from '@mantine/core';
import { useSesion } from '../sesion/SesionProveedor';
import { PasswordDespacho } from '../sesion/PasswordDespacho';
import { MODO_DEMO } from '../config';
import { IconChartBar, IconDoorExit, IconLogout, IconRoute } from '@tabler/icons-react';
import {
  EstadoVista,
  FranjaEstado,
  ModalConfirmacion,
  ShellRepartidor,
  type DestinoRepartidor,
} from '@despacho/componentes-compartidos';
import { useNavigate } from 'react-router-dom';
import type { ErrorOperacion } from '../api/errores';
import { useConexion } from './useConsulta';

export const destinos: DestinoRepartidor[] = [
  {
    id: 'ruta',
    ruta: '/repartidor/ruta',
    titulo: 'Mi Ruta',
    icono: <IconRoute size={24} aria-hidden="true" />,
  },
  {
    id: 'resumen',
    ruta: '/repartidor/resumen',
    titulo: 'Resumen',
    icono: <IconChartBar size={24} aria-hidden="true" />,
  },
  {
    id: 'cierre',
    ruta: '/repartidor/cierre',
    titulo: 'Cerrar jornada',
    // §8: Cerrar jornada usa IconDoorExit; IconLogout queda reservado para cerrar sesión.
    icono: <IconDoorExit size={24} aria-hidden="true" />,
  },
];

/**
 * Cerrar sesión con confirmación (Nielsen H5 y H3): un toque accidental en plena ruta
 * no debe expulsar al repartidor. La jornada no se cierra al salir.
 */
export function BotonCerrarSesion({ variante }: { variante: 'icono' | 'boton' }) {
  const { cerrar } = useSesion();
  const [confirmando, establecerConfirmando] = useState(false);
  return (
    <>
      {variante === 'icono' ? (
        <ActionIcon
          size={44}
          variant="transparent"
          color="white"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
          onClick={() => establecerConfirmando(true)}
        >
          <IconLogout size={22} aria-hidden="true" />
        </ActionIcon>
      ) : (
        <Button
          variant="subtle"
          color="gray"
          size="lg"
          leftSection={<IconLogout size={20} />}
          onClick={() => establecerConfirmando(true)}
        >
          Cerrar sesión
        </Button>
      )}
      <ModalConfirmacion
        abierto={confirmando}
        titulo="¿Cerrar sesión?"
        descripcion="Tu jornada sigue activa y tus despachos se conservan. Para volver a ver tu ruta tendrás que ingresar de nuevo."
        etiquetaConfirmar="Cerrar sesión"
        alConfirmar={() => {
          establecerConfirmando(false);
          cerrar('manual');
        }}
        alCancelar={() => establecerConfirmando(false)}
      />
    </>
  );
}

type PropiedadesPantalla = {
  titulo: string;
  children: ReactNode;
  /** Pantallas de la navegación inferior. */
  seccion?: 'ruta' | 'resumen' | 'cierre';
  estadoOperativo?: string | null;
  alVolver?: () => void;
  acciones?: ReactNode;
  franja?: ReactNode;
  accionEncabezado?: ReactNode;
};

/** Shell común: cabecera ink, aviso de conexión y pie de navegación o de acciones fijas. */
export function Pantalla({
  titulo,
  children,
  seccion,
  estadoOperativo = null,
  alVolver,
  acciones,
  franja,
  accionEncabezado,
}: PropiedadesPantalla) {
  const navigate = useNavigate();
  const enLinea = useConexion();
  return (
    <ShellRepartidor
      titulo={titulo}
      estadoOperativo={estadoOperativo}
      destinos={destinos}
      destinoActivo={seccion ?? null}
      modoPie={seccion ? 'navegacion' : acciones ? 'acciones' : 'ninguno'}
      accionesFijas={acciones}
      accionEncabezado={
        <Group gap={4} wrap="nowrap">
          {seccion && !MODO_DEMO && <PasswordDespacho cambio />}
          {accionEncabezado}
          {/* §22.E-P3: las vistas de detalle solo llevan regreso, código y estado en el encabezado. */}
          {seccion && <BotonCerrarSesion variante="icono" />}
        </Group>
      }
      franjas={
        <>
          {!enLinea && <FranjaEstado tipo="sinConexion" />}
          {franja}
        </>
      }
      alNavegar={(destino) => navigate(destino.ruta)}
      alVolver={alVolver}
    >
      {children}
    </ShellRepartidor>
  );
}

export function CargandoTarjetas({ cantidad = 3 }: { cantidad?: number }) {
  return (
    <EstadoVista
      estado="carga"
      esqueleto={
        <Stack gap="md">
          {Array.from({ length: cantidad }, (_, fila) => (
            <Skeleton key={fila} height={112} radius="md" />
          ))}
        </Stack>
      }
    />
  );
}

export function ErrorConsulta({
  error,
  alReintentar,
}: {
  error: ErrorOperacion;
  alReintentar: () => void;
}) {
  if (error.tipo === 'permiso')
    return <EstadoVista estado="sinPermiso" descripcion={error.message} />;
  if (error.tipo === 'noEncontrado')
    return <EstadoVista estado="noEncontrado" descripcion={error.message} />;
  return (
    <EstadoVista
      estado="error"
      titulo="No se pudo cargar"
      descripcion={error.message}
      accion={{ id: 'reintentar', etiqueta: 'Reintentar' }}
      alAccionar={alReintentar}
    />
  );
}
