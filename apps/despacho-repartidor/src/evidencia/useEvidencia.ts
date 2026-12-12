import { useCallback, useEffect, useRef, useState } from 'react';
import type { FaseCapturaEvidencia } from '@despacho/componentes-compartidos';
import { useOperacion } from '../api/ContextoOperacion';
import { aErrorOperacion } from '../api/errores';
import type { TipoEvidencia } from '../api/tipos';
import { optimizarFoto } from './optimizarFoto';
import { borrarFotoBorrador, guardarFotoBorrador, leerFotoBorrador } from './borrador';

export type EstadoEvidencia = {
  foto: File | null;
  fase: FaseCapturaEvidencia;
  progreso: number | null;
  error: string | undefined;
};

/**
 * Captura → optimización → carga. La foto subida se reutiliza en los reintentos del comando;
 * solo una foto nueva solicita otra autorización de carga. La foto optimizada se guarda como borrador para
 * recuperarla si el navegador recarga la pestaña al volver de la cámara.
 */
export function useEvidencia(idDespacho: string, tipo: TipoEvidencia, optimizar = optimizarFoto) {
  const operacion = useOperacion();
  const [estado, setEstado] = useState<EstadoEvidencia>({
    foto: null,
    fase: 'vacia',
    progreso: null,
    error: undefined,
  });
  const idEvidencia = useRef<{ foto: File; id: string } | null>(null);
  const generacion = useRef(0);
  const alcance = `${tipo.toLowerCase()}:${idDespacho}`;

  useEffect(() => {
    // Restaura el borrador solo si el repartidor no eligió otra foto mientras se leía.
    const inicial = generacion.current;
    let vigente = true;
    void leerFotoBorrador(alcance).then((foto) => {
      if (vigente && foto && inicial === generacion.current)
        setEstado({ foto, fase: 'lista', progreso: null, error: undefined });
    });
    return () => {
      vigente = false;
    };
  }, [alcance]);

  const seleccionar = useCallback(
    async (archivo: File) => {
      // Cada selección abre una generación; un procesamiento anterior que termine tarde se descarta.
      const actual = ++generacion.current;
      idEvidencia.current = null;
      setEstado({ foto: null, fase: 'procesando', progreso: null, error: undefined });
      try {
        const foto = await optimizar(archivo);
        if (actual === generacion.current) {
          setEstado({ foto, fase: 'lista', progreso: null, error: undefined });
          void guardarFotoBorrador(alcance, foto);
        }
      } catch (error) {
        if (actual === generacion.current)
          setEstado({
            foto: null,
            fase: 'error',
            progreso: null,
            error:
              error instanceof Error ? error.message : 'No se pudo procesar la foto. Toma otra.',
          });
      }
    },
    [optimizar, alcance],
  );

  const descartar = useCallback(() => {
    generacion.current++;
    idEvidencia.current = null;
    setEstado({ foto: null, fase: 'vacia', progreso: null, error: undefined });
    void borrarFotoBorrador(alcance);
  }, [alcance]);

  /** Devuelve el idEvidencia de la foto actual, subiéndola solo si aún no se subió. */
  const asegurarCarga = useCallback(async (): Promise<string> => {
    const foto = estado.foto;
    if (!foto) throw new Error('Toma la foto antes de confirmar.');
    if (idEvidencia.current?.foto === foto) return idEvidencia.current.id;
    setEstado((previo) => ({ ...previo, fase: 'subiendo', progreso: 0, error: undefined }));
    try {
      const id = await operacion.subirEvidencia(idDespacho, tipo, foto, (progreso) =>
        setEstado((previo) => ({ ...previo, progreso })),
      );
      idEvidencia.current = { foto, id };
      setEstado((previo) => ({ ...previo, fase: 'cargada', progreso: null }));
      return id;
    } catch (error) {
      const mensaje = aErrorOperacion(error).message;
      setEstado((previo) => ({ ...previo, fase: 'error', progreso: null, error: mensaje }));
      throw error;
    }
  }, [estado.foto, idDespacho, operacion, tipo]);

  return { ...estado, seleccionar, descartar, asegurarCarga };
}
