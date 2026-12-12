import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Alert, Badge, Button, Group, Modal, SimpleGrid, Stack, Tabs, Text } from '@mantine/core';
import { IconCalendarEvent, IconCalendarTime, IconRefresh, IconRepeat } from '@tabler/icons-react';
import {
  EncabezadoPagina,
  EstadoVista,
  TarjetaKpi,
  type EstadoConsulta,
} from '@despacho/componentes-compartidos';
import { useClienteApi } from '../../cliente/useClienteApi';
import { consultarPendientes, consultarZonas } from './api';
import {
  diaSiguiente,
  filtrosIniciales,
  formatoInstante,
  leerFiltros,
  parametrosFiltros,
  type FiltrosPendientes,
  type Pendiente,
} from './modelo';
import { useLecturaProgramacion, useVigenciaProgramacion } from './useLecturaProgramacion';
import { FiltrosProgramacion } from './FiltrosProgramacion';
import { TablaCola } from './TablaCola';
import { ModalAsignacion } from './ModalAsignacion';
import { ModalAdelanto } from './ModalAdelanto';
import { ResumenDespacho } from './ResumenDespacho';
import { RutasProgramacion } from './RutasProgramacion';
import clases from './Programacion.module.css';

/** Cambiar/cerrar sesión desmonta consultas, selección y formularios protegidos. */
export function PaginaProgramacion() {
  const [sesion, establecerSesion] = useState(0);
  useEffect(() => {
    const cambiar = () => establecerSesion((valor) => valor + 1);
    const almacen = (evento: StorageEvent) => {
      if (!evento.key || evento.key.startsWith('despacho.')) cambiar();
    };
    window.addEventListener('despacho:sesion', cambiar);
    window.addEventListener('storage', almacen);
    return () => {
      window.removeEventListener('despacho:sesion', cambiar);
      window.removeEventListener('storage', almacen);
    };
  }, []);
  return <PanelProgramacion key={sesion} />;
}

function PanelProgramacion() {
  const cliente = useClienteApi();
  const [pestania, establecerPestania] = useState<string | null>('pendientes');
  const [rutaOcupada, establecerRutaOcupada] = useState(false);
  const ubicacion = useLocation();
  const [parametros, establecerParametros] = useSearchParams();
  const clave = parametros.toString();
  const { filtros, errores } = useMemo(() => leerFiltros(new URLSearchParams(clave)), [clave]);
  const valida = Object.keys(errores).length === 0;
  const [denegada, establecerDenegada] = useState(false);
  const [asignacion, establecerAsignacion] = useState<Pendiente | null>(null);
  const [adelanto, establecerAdelanto] = useState<Pendiente | null>(null);
  const [detalle, establecerDetalle] = useState<Pendiente | null>(null);
  const origenModal = useRef<HTMLElement | null>(null);
  const actualizar = useRef<HTMLButtonElement>(null);
  // La identidad de navegación fuerza una lectura incluso al restaurar la misma URL.
  const cargar = useCallback(
    (signal: AbortSignal) => consultarPendientes(cliente, new URLSearchParams(clave), signal),
    [cliente, clave, ubicacion.key],
  );
  const cargarZonas = useCallback(
    (signal: AbortSignal) => consultarZonas(cliente, signal),
    [cliente],
  );
  const consulta = useLecturaProgramacion(cargar, valida && !denegada && pestania === 'pendientes');
  const catalogo = useLecturaProgramacion(cargarZonas, !denegada && pestania === 'pendientes');
  const sinPermiso = denegada || Boolean(consulta.error?.permiso || catalogo.error?.permiso);
  const denegar = useCallback(() => {
    establecerDenegada(true);
    establecerAsignacion(null);
    establecerAdelanto(null);
    establecerDetalle(null);
  }, []);
  useEffect(() => {
    if (sinPermiso) denegar();
  }, [sinPermiso, denegar]);
  // La lectura periódica se pausa con un modal abierto
  // para que la cola no cambie mientras el gestor decide.
  useVigenciaProgramacion(
    consulta.actualizar,
    pestania === 'pendientes' && !sinPermiso && valida && !asignacion && !adelanto && !detalle,
  );
  const pagina = consulta.datos;
  const zonas = catalogo.datos ?? [];
  const cambiar = (cambio: Partial<FiltrosPendientes>) =>
    establecerParametros(parametrosFiltros({ ...filtros, pagina: 1, ...cambio }));
  const limpiar = () =>
    establecerParametros(
      parametrosFiltros({ ...filtrosIniciales, tamanoPagina: filtros.tamanoPagina }),
    );
  const refrescar = () => {
    consulta.actualizar();
    catalogo.actualizar();
  };
  const recordarFoco = () => {
    origenModal.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  };
  // Espera un frame para que el modal ya esté cerrado. Si el origen desapareció o quedó
  // deshabilitado, el foco pasa a Actualizar.
  const devolverFoco = () =>
    requestAnimationFrame(() => {
      const destino = origenModal.current;
      if (destino?.isConnected && !destino.hasAttribute('disabled')) destino.focus();
      else actualizar.current?.focus();
    });
  const recargarCola = () => {
    establecerAsignacion(null);
    establecerAdelanto(null);
    establecerDetalle(null);
    refrescar();
    devolverFoco();
  };
  useEffect(() => {
    // Si la página pedida ya no existe, vuelve a la última válida sin añadir entrada al historial.
    if (pagina && filtros.pagina > Math.max(1, pagina.totalPaginas))
      establecerParametros(
        parametrosFiltros({ ...filtros, pagina: Math.max(1, pagina.totalPaginas) }),
        { replace: true },
      );
  }, [pagina, filtros, establecerParametros]);
  const hayFiltros = Boolean(
    filtros.idZona || filtros.fechaDesde || filtros.fechaHasta || filtros.tipoIntento !== 'TODOS',
  );
  const estado: EstadoConsulta =
    !valida || consulta.error
      ? 'error'
      : consulta.cargando
        ? 'carga'
        : pagina?.contenido.length
          ? 'datos'
          : hayFiltros
            ? 'sinResultados'
            : 'vacio';
  const bloqueada = sinPermiso || !valida || consulta.cargando;
  const hoy = pagina?.fechaActualServidor;
  const indicador = (id: string) => {
    if (id === 'reintentos')
      cambiar({ tipoIntento: filtros.tipoIntento === 'REINTENTOS' ? 'TODOS' : 'REINTENTOS' });
    else if (hoy && id === 'hoy')
      cambiar({
        fechaDesde: '',
        fechaHasta: filtros.fechaHasta === hoy && !filtros.fechaDesde ? '' : hoy,
      });
    else if (hoy)
      cambiar({
        fechaHasta: '',
        fechaDesde:
          filtros.fechaDesde === diaSiguiente(hoy) && !filtros.fechaHasta ? '' : diaSiguiente(hoy),
      });
  };
  return (
    <Stack gap="lg" className={clases.pagina}>
      <EstadoVista
        estado={sinPermiso ? 'sinPermiso' : 'datos'}
        alAccionar={() => {
          establecerDenegada(false);
          refrescar();
        }}
      >
        <Tabs
          value={pestania}
          onChange={(valor) => {
            if (!rutaOcupada && !asignacion && !adelanto && !detalle) establecerPestania(valor);
          }}
          keepMounted={false}
        >
          <Stack gap="lg">
            <EncabezadoPagina
              titulo="Programación y asignación"
              subtitulo="Organiza los despachos de hoy y prepara las próximas entregas."
              pestanias={
                <Tabs.List>
                  <Tabs.Tab
                    value="pendientes"
                    disabled={rutaOcupada}
                    rightSection={
                      pagina && (
                        <Badge color="gray" variant="light">
                          {pagina.indicadores.pendientesHoy + pagina.indicadores.programadosFuturo}
                        </Badge>
                      )
                    }
                  >
                    Cola de pendientes
                  </Tabs.Tab>
                  <Tabs.Tab value="rutas" disabled={Boolean(asignacion || adelanto || detalle)}>
                    Rutas por repartidor
                  </Tabs.Tab>
                </Tabs.List>
              }
            />
            <Tabs.Panel value="pendientes">
              <Stack gap="lg">
                <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} className={clases.kpis}>
                  <TarjetaKpi
                    id="hoy"
                    etiqueta="Pendientes para hoy"
                    valor={pagina?.indicadores.pendientesHoy ?? null}
                    icono={<IconCalendarTime size={24} aria-hidden="true" />}
                    accionable
                    cargando={consulta.cargando}
                    disabled={!pagina || bloqueada}
                    seleccionada={Boolean(hoy && filtros.fechaHasta === hoy && !filtros.fechaDesde)}
                    descripcion="Incluye fechas anteriores a hoy"
                    alSeleccionar={indicador}
                  />
                  <TarjetaKpi
                    id="futuro"
                    etiqueta="Programados a futuro"
                    valor={pagina?.indicadores.programadosFuturo ?? null}
                    icono={
                      <IconCalendarEvent
                        size={24}
                        color="var(--ia-color-info-default)"
                        aria-hidden="true"
                      />
                    }
                    accionable
                    cargando={consulta.cargando}
                    disabled={!pagina || bloqueada}
                    seleccionada={Boolean(
                      hoy && filtros.fechaDesde === diaSiguiente(hoy) && !filtros.fechaHasta,
                    )}
                    descripcion="Se asignan desde su fecha programada"
                    alSeleccionar={indicador}
                  />
                  <TarjetaKpi
                    id="reintentos"
                    etiqueta="Reintentos"
                    valor={pagina?.indicadores.reintentos ?? null}
                    icono={
                      <IconRepeat
                        size={24}
                        color="var(--ia-color-warning-default)"
                        aria-hidden="true"
                      />
                    }
                    accionable
                    cargando={consulta.cargando}
                    disabled={!pagina || bloqueada}
                    seleccionada={filtros.tipoIntento === 'REINTENTOS'}
                    descripcion="Despachos con reprogramaciones previas"
                    alSeleccionar={indicador}
                  />
                </SimpleGrid>
                {catalogo.error && (
                  <Alert color="yellow.8" title="No se pudo cargar el catálogo de zonas">
                    <Text>{catalogo.error.mensaje}</Text>
                    <Button type="button" variant="outline" mt="sm" onClick={catalogo.actualizar}>
                      Reintentar zonas
                    </Button>
                  </Alert>
                )}
                <FiltrosProgramacion
                  filtros={filtros}
                  zonas={zonas}
                  errores={{ ...errores, ...consulta.error?.campos }}
                  consultando={consulta.cargando}
                  alCambiar={cambiar}
                  alLimpiar={limpiar}
                />
                {!valida && (
                  <Alert color="red.8" title="Revisa los filtros de la URL" role="alert">
                    {Object.entries(errores).map(([campo, mensaje]) => (
                      <Text key={campo}>
                        {campo}: {mensaje}
                      </Text>
                    ))}
                    <Button type="button" variant="outline" mt="sm" onClick={limpiar}>
                      Restablecer consulta
                    </Button>
                  </Alert>
                )}
                {consulta.error && (
                  <Alert color="red.8" title="No se pudo consultar la cola" role="alert">
                    {consulta.error.mensaje}
                  </Alert>
                )}
                <Group justify="space-between">
                  <Text size="sm" c="dimmed">
                    {pagina
                      ? `Última consulta: ${formatoInstante.format(new Date(pagina.consultadoEn))} · America/Lima`
                      : 'Los indicadores corresponden a toda la cola, antes de aplicar filtros.'}
                  </Text>
                  <Button
                    ref={actualizar}
                    variant="subtle"
                    type="button"
                    size="sm"
                    mih={44}
                    disabled={consulta.cargando}
                    leftSection={<IconRefresh size={20} aria-hidden="true" />}
                    onClick={refrescar}
                  >
                    Actualizar
                  </Button>
                </Group>
                <TablaCola
                  pagina={pagina}
                  estado={estado}
                  bloqueada={bloqueada}
                  alAsignar={(d) => {
                    recordarFoco();
                    establecerAsignacion(d);
                  }}
                  alAdelantar={(d) => {
                    recordarFoco();
                    establecerAdelanto(d);
                  }}
                  alVerDetalle={(d) => {
                    recordarFoco();
                    establecerDetalle(d);
                  }}
                  alCambiarPagina={(numero) => cambiar({ pagina: numero })}
                  alCambiarTamano={(tamano) => cambiar({ tamanoPagina: tamano })}
                  alLimpiar={limpiar}
                  alReintentar={refrescar}
                />
                {adelanto && hoy && (
                  <ModalAdelanto
                    despacho={adelanto}
                    hoy={hoy}
                    alCerrar={() => {
                      establecerAdelanto(null);
                      devolverFoco();
                    }}
                    alActualizarCola={recargarCola}
                    alDenegar={denegar}
                  />
                )}
                {asignacion && (
                  <ModalAsignacion
                    despacho={asignacion}
                    zonas={zonas}
                    alCerrar={() => {
                      establecerAsignacion(null);
                      devolverFoco();
                    }}
                    alActualizarCola={recargarCola}
                    alDenegar={denegar}
                  />
                )}
                {detalle && (
                  <Modal
                    opened
                    title={`Detalle del despacho ${detalle.codigoOperativo}`}
                    size={880}
                    radius="lg"
                    returnFocus={false}
                    closeButtonProps={{ 'aria-label': 'Cerrar detalle' }}
                    classNames={{
                      content: clases.modal,
                      title: clases.tituloModal,
                      header: clases.cabeceraModal,
                      body: clases.cuerpoModal,
                    }}
                    onClose={() => {
                      establecerDetalle(null);

                      // Restaura el foco para seguir navegando con el teclado,
                      // incluso si el botón que abrió el detalle ya no está disponible.
                      devolverFoco();
                    }}
                  >
                    <ResumenDespacho despacho={detalle} />
                  </Modal>
                )}
              </Stack>
            </Tabs.Panel>
            <Tabs.Panel value="rutas">
              <RutasProgramacion alDenegar={denegar} alOcupar={establecerRutaOcupada} />
            </Tabs.Panel>
          </Stack>
        </Tabs>
      </EstadoVista>
    </Stack>
  );
}
