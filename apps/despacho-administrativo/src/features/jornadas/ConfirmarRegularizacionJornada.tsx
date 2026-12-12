import { Button, List, Text } from '@mantine/core';
import { ModalConfirmacion, notificarOperacion } from '@despacho/componentes-compartidos';
import type { ClienteApi } from '../../cliente/useClienteApi';
import { fechaLegible, type JornadaAnteriorActiva } from './modelo';
import { regularizarJornada } from './api';
import { useMutacionJornada } from './useMutacionJornada';

/** ES-F03-09: el gestor regulariza una jornada de un día anterior que quedó con despachos pendientes. */
export function ConfirmarRegularizacionJornada({
  cliente,
  jornada,
  habilitada,
  alCerrar,
  alGuardar,
  alDenegar,
}: {
  cliente: ClienteApi;
  jornada: JornadaAnteriorActiva;
  habilitada: boolean;
  alCerrar: () => void;
  alGuardar: () => void;
  alDenegar: () => void;
}) {
  const operacion = useMutacionJornada(alDenegar);
  const fecha = fechaLegible(jornada.fecha);
  return (
    <ModalConfirmacion
      abierto
      titulo="Regularizar jornada"
      descripcion={`La jornada de ${jornada.nombreRepartidor} (${jornada.placa}) del ${fecha} quedó abierta con despachos pendientes.`}
      etiquetaConfirmar="Regularizar y cerrar"
      intencion="destructiva"
      procesando={operacion.procesando}
      error={operacion.error}
      confirmacionDeshabilitada={!habilitada || operacion.incierta}
      alCancelar={alCerrar}
      alConfirmar={() => {
        if (!habilitada) return;
        void operacion.ejecutar(async () => {
          await regularizarJornada(cliente, jornada.idJornada);
          if (!operacion.estaVigente()) return;
          notificarOperacion({
            id: `jornada-regularizacion-${jornada.idJornada}`,
            tipo: 'exito',
            mensaje: 'Jornada regularizada y cerrada.',
          });
          alGuardar();
        });
      }}
    >
      <Text size="sm">Al confirmar:</Text>
      <List size="sm" spacing={4}>
        <List.Item>
          Los despachos asignados o en camino pasan a Fallido como No intentado.
        </List.Item>
        <List.Item>Esos paquetes deben volver al centro de distribución.</List.Item>
        <List.Item>La jornada se cierra a tu nombre y no se puede deshacer.</List.Item>
      </List>
      {operacion.incierta && (
        <>
          <Text>Consulta el estado confirmado antes de repetir.</Text>
          <Button variant="outline" onClick={alCerrar}>
            Consultar estado
          </Button>
        </>
      )}
    </ModalConfirmacion>
  );
}
