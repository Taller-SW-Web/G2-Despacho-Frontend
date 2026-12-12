import { useCallback, useState } from 'react';
import { guardarCampoBorrador, leerCampoBorrador } from './borrador';

/** Estado de texto que sobrevive a la recarga de la pestaña (sessionStorage). */
export function useCampoBorrador(clave: string, inicial = '') {
  const [valor, setValor] = useState(() => leerCampoBorrador(clave) ?? inicial);
  const cambiar = useCallback(
    (nuevo: string) => {
      setValor(nuevo);
      guardarCampoBorrador(clave, nuevo);
    },
    [clave],
  );
  return [valor, cambiar] as const;
}
