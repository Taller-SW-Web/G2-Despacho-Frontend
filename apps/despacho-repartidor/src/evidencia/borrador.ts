/**
 * Borradores de entrega y fallo. Al volver de la cámara, el navegador móvil puede recargar la pestaña:
 * la foto ya optimizada se guarda en IndexedDB y los campos de texto en sessionStorage, para retomar la
 * misma pantalla sin repetir la captura. Se borran al registrar el resultado, al descartar la foto,
 * al cerrar sesión y, la foto, a las 12 horas.
 */
const BASE = 'despacho-repartidor';
const TABLA = 'borradores';
const PREFIJO_CAMPOS = 'despacho.borrador.';
const VIGENCIA_MS = 12 * 60 * 60 * 1000;

type Registro = { foto: Blob; nombre: string; tipo: string; guardadoEn: number };

function abrir(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolver) => {
    try {
      const solicitud = indexedDB.open(BASE, 1);
      solicitud.onupgradeneeded = () => solicitud.result.createObjectStore(TABLA);
      solicitud.onsuccess = () => resolver(solicitud.result);
      solicitud.onerror = () => resolver(null);
      solicitud.onblocked = () => resolver(null);
    } catch {
      resolver(null);
    }
  });
}

async function operar<T>(
  modo: IDBTransactionMode,
  accion: (tabla: IDBObjectStore) => IDBRequest,
): Promise<T | undefined> {
  const base = await abrir();
  if (!base) return undefined;
  try {
    return await new Promise<T | undefined>((resolver) => {
      const transaccion = base.transaction(TABLA, modo);
      const solicitud = accion(transaccion.objectStore(TABLA));
      transaccion.oncomplete = () => resolver(solicitud.result as T);
      transaccion.onerror = () => resolver(undefined);
      transaccion.onabort = () => resolver(undefined);
    });
  } catch {
    return undefined;
  } finally {
    base.close();
  }
}

export async function leerFotoBorrador(alcance: string): Promise<File | null> {
  const registro = await operar<Registro>('readonly', (tabla) => tabla.get(alcance));
  if (!registro || !(registro.foto instanceof Blob)) return null;
  if (Date.now() - registro.guardadoEn > VIGENCIA_MS) {
    await borrarFotoBorrador(alcance);
    return null;
  }
  return new File([registro.foto], registro.nombre, {
    type: registro.tipo,
    lastModified: registro.guardadoEn,
  });
}

export async function guardarFotoBorrador(alcance: string, foto: File): Promise<void> {
  const registro: Registro = {
    foto,
    nombre: foto.name,
    tipo: foto.type,
    guardadoEn: Date.now(),
  };
  await operar('readwrite', (tabla) => tabla.put(registro, alcance));
}

export async function borrarFotoBorrador(alcance: string): Promise<void> {
  await operar('readwrite', (tabla) => tabla.delete(alcance));
}

function almacenCampos(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function leerCampoBorrador(clave: string): string | null {
  return almacenCampos()?.getItem(PREFIJO_CAMPOS + clave) ?? null;
}

export function guardarCampoBorrador(clave: string, valor: string | null) {
  try {
    if (valor) almacenCampos()?.setItem(PREFIJO_CAMPOS + clave, valor);
    else almacenCampos()?.removeItem(PREFIJO_CAMPOS + clave);
  } catch {
    /* Sin almacenamiento, el campo vive solo en memoria. */
  }
}

/** Retira fotos y campos del borrador de un despacho tras registrar su resultado. */
export function limpiarBorrador(alcance: string, campos: string[]) {
  campos.forEach((campo) => guardarCampoBorrador(`${alcance}:${campo}`, null));
  void borrarFotoBorrador(alcance);
}

/** Al cerrar sesión no deben quedar fotos ni datos de entregas en el equipo. */
export async function limpiarTodosLosBorradores(): Promise<void> {
  const almacen = almacenCampos();
  if (almacen)
    for (const clave of Object.keys(almacen))
      if (clave.startsWith(PREFIJO_CAMPOS)) almacen.removeItem(clave);
  await operar('readwrite', (tabla) => tabla.clear());
}
