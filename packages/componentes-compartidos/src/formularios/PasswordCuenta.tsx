import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActionIcon,
  Alert,
  Button,
  Modal,
  PasswordInput,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { IconKey } from '@tabler/icons-react';

type Politica = {
  longitudMinima: number;
  historial: number;
  requiereMayuscula: boolean;
  requiereMinuscula: boolean;
  requiereDigito: boolean;
  requiereCaracterEspecial: boolean;
};
type Propiedades = {
  politica: () => Promise<Politica>;
  recuperar: (correo: string) => Promise<void>;
  cambiar?: (actual: string, nueva: string) => Promise<void>;
  /** Acción compacta de 44 px sobre la cabecera oscura del repartidor. */
  enCabecera?: boolean;
  /** Permite componer el disparador manteniendo el modal fuera del menú de usuario. */
  children?: (abrir: () => void) => ReactNode;
};

/** No persiste secretos ni realiza restablecimiento: el correo conduce a la pantalla de G7. */
export function PasswordCuenta({
  politica,
  recuperar,
  cambiar,
  enCabecera = false,
  children,
}: Propiedades) {
  const [abierto, setAbierto] = useState(false);
  const [correo, setCorreo] = useState('');
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [reglas, setReglas] = useState<Politica | null>(null);
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [hasta, setHasta] = useState(0);
  const [ahora, setAhora] = useState(Date.now());
  const curso = useRef(false);
  const vigente = useRef(true);
  useEffect(() => {
    vigente.current = true;
    return () => {
      vigente.current = false;
    };
  }, []);
  useEffect(() => {
    if (!abierto || !cambiar) return;
    let cancelado = false;
    politica()
      .then((valor) => {
        if (!cancelado) setReglas(valor);
      })
      .catch(() => {
        if (!cancelado) setError('No se pudo consultar la política. Cierra y vuelve a intentar.');
      });
    return () => {
      cancelado = true;
    };
  }, [abierto, Boolean(cambiar), politica]);
  useEffect(() => {
    if (!hasta) return;
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(reloj);
  }, [hasta]);
  function cerrar() {
    if (curso.current) return;
    setAbierto(false);
    setActual('');
    setNueva('');
    setConfirmacion('');
    setCorreo('');
    setError('');
    setExito('');
    setReglas(null);
  }
  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (curso.current || Date.now() < hasta) return;
    if (cambiar && nueva !== confirmacion) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    if (cambiar && !reglas) return;
    curso.current = true;
    setOcupado(true);
    setError('');
    setExito('');
    try {
      if (cambiar) await cambiar(actual, nueva);
      else await recuperar(correo);
      if (vigente.current)
        setExito(
          cambiar
            ? 'Contraseña actualizada. Tu sesión actual se conserva.'
            : 'Si la cuenta permite la recuperación, recibirás un enlace por correo. Ábrelo en Seguridad; vence en 30 minutos.',
        );
    } catch (fallo) {
      if (vigente.current) {
        setError(fallo instanceof Error ? fallo.message : 'No se pudo completar la solicitud.');
        const espera = (fallo as { reintentarEn?: number })?.reintentarEn;
        if (typeof espera === 'number') {
          setHasta(espera);
          setAhora(Date.now());
        }
      }
    } finally {
      curso.current = false;
      if (vigente.current) {
        setOcupado(false);
        setActual('');
        setNueva('');
        setConfirmacion('');
      }
    }
  }
  const titulo = cambiar ? 'Cambiar contraseña' : 'Olvidé mi contraseña';
  return (
    <>
      {children ? (
        children(() => setAbierto(true))
      ) : enCabecera ? (
        <ActionIcon
          size={44}
          variant="transparent"
          color="white"
          aria-label={titulo}
          title={titulo}
          onClick={() => setAbierto(true)}
        >
          <IconKey size={22} aria-hidden="true" />
        </ActionIcon>
      ) : (
        <Button variant="default" size="xs" onClick={() => setAbierto(true)}>
          {titulo}
        </Button>
      )}
      <Modal
        opened={abierto}
        onClose={cerrar}
        title={titulo}
        closeOnEscape={!ocupado}
        closeOnClickOutside={!ocupado}
        withCloseButton={!ocupado}
      >
        <form onSubmit={enviar}>
          <Stack>
            {error && (
              <Alert color="red" role="alert">
                {error}
              </Alert>
            )}
            {exito && (
              <Alert color="green" role="status">
                {exito}
              </Alert>
            )}
            {!exito && (
              <>
                {cambiar ? (
                  <>
                    {reglas && (
                      <Text size="sm">
                        Mínimo {reglas.longitudMinima} caracteres.
                        {reglas.requiereMayuscula && ' Incluye mayúscula.'}
                        {reglas.requiereMinuscula && ' Incluye minúscula.'}
                        {reglas.requiereDigito && ' Incluye número.'}
                        {reglas.requiereCaracterEspecial && ' Incluye carácter especial.'}
                        {` No reutilices las últimas ${reglas.historial} contraseñas. Seguridad valida las demás restricciones.`}
                      </Text>
                    )}
                    <PasswordInput
                      label="Contraseña actual"
                      aria-label="Contraseña actual"
                      autoComplete="current-password"
                      required
                      value={actual}
                      onChange={(e) => setActual(e.currentTarget.value)}
                      disabled={ocupado}
                    />
                    <PasswordInput
                      label="Nueva contraseña"
                      aria-label="Nueva contraseña"
                      autoComplete="new-password"
                      required
                      value={nueva}
                      onChange={(e) => setNueva(e.currentTarget.value)}
                      disabled={ocupado}
                    />
                    <PasswordInput
                      label="Confirmar nueva contraseña"
                      aria-label="Confirmar nueva contraseña"
                      autoComplete="new-password"
                      required
                      value={confirmacion}
                      onChange={(e) => setConfirmacion(e.currentTarget.value)}
                      disabled={ocupado}
                    />
                  </>
                ) : (
                  <TextInput
                    label="Correo"
                    aria-label="Correo"
                    type="email"
                    autoComplete="email"
                    required
                    value={correo}
                    onChange={(e) => setCorreo(e.currentTarget.value)}
                    disabled={ocupado}
                  />
                )}
                {hasta > ahora && (
                  <Text role="status">
                    Puedes reintentar en {Math.ceil((hasta - ahora) / 1000)} segundos.
                  </Text>
                )}
                <Button
                  type="submit"
                  loading={ocupado}
                  disabled={hasta > ahora || Boolean(cambiar && !reglas)}
                >
                  {' '}
                  {cambiar ? 'Guardar contraseña' : 'Solicitar enlace'}{' '}
                </Button>
              </>
            )}
          </Stack>
        </form>
      </Modal>
    </>
  );
}
