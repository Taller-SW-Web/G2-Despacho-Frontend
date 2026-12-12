# G2 — Frontend de Despacho y Entrega a Domicilio

Monorepositorio con dos aplicaciones React, TypeScript, Vite y Mantine. Administración gestiona distritos, zonas, programación, incidencias y flota. La PWA del repartidor permite consultar la ruta, registrar el resultado de las entregas y cerrar la jornada. Ambas consumen las APIs mediante el Gateway de Despacho.

## Arranque local

Ambas apps ofrecen recuperación desde el login y cambio de contraseña desde la sesión.
En Administración, **Cambiar contraseña** está en el menú del usuario, junto a **Cerrar sesión**.
Programación no ofrece generación de pedidos de prueba ni su personalización; la cola
se alimenta mediante las integraciones de negocio. Los históricos existentes no se eliminan.
La recuperación envía el correo a G7; el enlace abre su pantalla existente de restablecimiento,
no una pantalla de Despacho. Usan `VITE_SEGURIDAD_URL` o el Gateway con `SEGURIDAD_URL`
configurado. El doble local no implementa contraseñas: para probar correo se necesita G7 autorizado.
Pruebas de interfaz con API interceptada: `npm run test:password:e2e` (también en CI).
Cubren recuperación y cambio autenticado en ambas apps a 390, 1024 y 1440 píxeles.
El cambio está disponible desde la sesión; en la PWA se abre con el icono de llave de
las pantallas principales, sin añadir acciones a la cabecera de detalle. Una contraseña
actual incorrecta conserva la sesión; `TOKEN_INVALIDO` retira la sesión y vuelve al acceso.
Estas pruebas no acreditan correo ni restablecimiento real en G7.

Requisitos: Node.js 20 o superior, npm 10 o superior y el [Compose del backend](https://github.com/Taller-SW-Web/G2-Despacho-Backend#arranque-local) para usar APIs locales.

Desde la raíz del frontend, instalar los paquetes y preparar la configuración de cada aplicación en PowerShell:

```powershell
npm ci
if (-not (Test-Path apps/despacho-administrativo/.env)) {
  Copy-Item apps/despacho-administrativo/.env.example apps/despacho-administrativo/.env
}
if (-not (Test-Path apps/despacho-repartidor/.env)) {
  Copy-Item apps/despacho-repartidor/.env.example apps/despacho-repartidor/.env
}
```

En terminales separadas, desde la raíz:

| Aplicación | Comando | Acceso |
|---|---|---|
| Administración | `npm run dev:administrativo` | [localhost:5173/acceso](http://localhost:5173/acceso) |
| Repartidor | `npm run dev:repartidor` | [localhost:5174/repartidor/acceso](http://localhost:5174/repartidor/acceso) |

Las plantillas de [Administración](./apps/despacho-administrativo/.env.example) y [Repartidor](./apps/despacho-repartidor/.env.example) apuntan al Gateway `http://localhost:8080`, usan Seguridad a través del Gateway (`VITE_SEGURIDAD_URL` vacío) y habilitan el buzón OTP local. Ajustar el origen si cambia el puerto del Gateway y reiniciar Vite. Las variables `VITE_*` se exponen al navegador; mantener las credenciales fuera de ellas.

## Acceso, MFA y sesión de ambas apps

- **Gestor local:** `gestor@despacho.pe` con clave ficticia `Ruta2026!`. En `/acceso`, solicitar el código MFA y usar el que muestra el buzón simulado. El proxy de Vite usa Seguridad temporal en `127.0.0.1:8090`.
- **Repartidor local:** `gerardo@despacho.pe` o `kevin@despacho.pe`, con la misma clave ficticia. El gestor debe vincular la cuenta a un perfil activo y abrir una jornada antes de asignarle despachos. Entrega y fallo con foto requieren Storage en Operación.
- **Herramientas de desarrollo:** `/desarrollo/f01` conserva el probador de cobertura y el generador de sesión temporal. Para recorrer la PWA sin backend, usar `VITE_MODO_DEMO=true` y el usuario de demostración `repartidor.prueba` con la clave ficticia anterior. La demo guarda sus datos en memoria.

El acceso habitual mantiene la sesión en memoria y pide volver a ingresar al recargar. Para una integración con G7 se deshabilita el buzón temporal con `VITE_SEGURIDAD_LOCAL=false`. Los requisitos del acceso humano se mantienen en el [contrato de integración](https://github.com/Taller-SW-Web/G2-Despacho-Specs/blob/main/integraciones/api-contract.md#86-acceso-humano-de-ambas-aplicaciones).

Al vincular una cuenta nueva, el backend consulta su estado en Seguridad. El formulario distingue
cuenta no habilitada, servicio no disponible y respuesta inválida, conserva el UUID y no reenvía
automáticamente. Estos rechazos conocidos no confirman un vínculo ni cierran la sesión del gestor.
Una respuesta de resultado incierto mantiene el flujo conservador de consultar el listado.

## Pruebas y construcción

En **Programación y asignación**, los despachos futuros ofrecen **Adelantar a hoy**. Requiere motivo y confirmación; mantiene el despacho pendiente y no reserva capacidad. Tras recargar la cola se asigna mediante el flujo habitual. Un resultado incierto ofrece **Recuperar adelanto** con el comando original, sin doble envío. Requiere el backend que implemente [Gestión §3.2.3](https://github.com/Taller-SW-Web/G2-Despacho-Specs/blob/main/integraciones/api-contract-gestion-despachos.md#323-adelantar-un-despacho-a-hoy).

```powershell
npm test
npm run test:f01
npm run test:administrativo
npm run test -w @despacho/repartidor
npm run typecheck
npm run build
```

Las suites unitarias usan datos y APIs simulados. Los recorridos Playwright tienen requisitos distintos; F-01 escribe en las APIs configuradas y F-04 requiere instancias desechables de Gestión. Consultar la [guía de pruebas y despliegue](./docs/pruebas-y-despliegue.md) antes de ejecutarlos.

`test:f01` incluye zonas, distritos y geometrías. El botón **Distritos** está en el encabezado de **Zonas y tarifas**, junto a **Actualizar** y **Nueva zona**. Abre `/distritos`, con formulario a la izquierda y listado a la derecha; en móvil se apilan y la tabla tiene desplazamiento horizontal interno. Crear, editar, desactivar y reactivar mantienen abierta la administración y conservan sus filtros. **Volver a zonas** restaura nombre, distrito, estado y página de la consulta original y renueva el catálogo distrital. `/distritos/nuevo` y `/distritos/:id/editar` abren la misma pantalla en alta o edición. Las tres rutas mantienen Zonas y tarifas como sección activa, sin otra entrada en el menú lateral. Los borradores requieren descarte explícito, los conflictos conservan valores y **Actualizar distritos** renueva solo el listado. El formulario de zonas conserva y señala sus distritos asociados inactivos, manteniendo la cobertura exclusivamente postal.

Para `npm run test:distritos:e2e`, preparar primero el [Compose desechable de distritos del backend](https://github.com/Taller-SW-Web/G2-Despacho-Backend/blob/develop/docs/pruebas.md#administración-de-distritos-navegador-y-gateway-aislados). Playwright inicia su Vite en `127.0.0.1:4187` y usa Gateway/Seguridad temporal en `18080/18090`, con JWT y Productos simulados. Requiere una base nueva de ese entorno para cada ejecución. Capturas de escritorio y móvil en `test-results/distritos/`; no representan aceptación humana ni integración con G6/G7 publicados.

## Mapas e importación GeoJSON

- En **Distritos**, alternar **Tabla / Mapa** para filtrar, consultar ficha y centrar límites. Los registros sin geometría siguen disponibles en la lista.
- **Importar geometrías** recibe un archivo individual o una colección. Indicar fuente/revisión, revisar correspondencias, validar y confirmar. Las sugerencias nominales requieren selección explícita. Una respuesta perdida conserva propuesta y clave para **Reintentar confirmación**.
- En el formulario de zona, **Mostrar mapa de selección** sincroniza polígonos y selector sin guardar automáticamente. Conserva códigos postales, referencias postales e inactivos existentes. En el listado, la acción **Mapa de [zona]** consulta su composición.
- Leaflet y su CSS se cargan de forma diferida. `VITE_MAPA_TESELAS_URL` configura el proveedor y `VITE_MAPA_ATRIBUCION` su crédito visible; un URL vacío desactiva teselas. Reiniciar Vite o reconstruir al cambiar estas variables públicas. Si el proveedor falla, los límites y la lista siguen disponibles.

Para el recorrido real aislado, seguir [la guía de geometrías del backend](https://github.com/Taller-SW-Web/G2-Despacho-Backend/blob/develop/docs/pruebas.md#geometrías-y-mapas-administrativos-f-01), preparar una base desechable y los archivos reproducibles y ejecutar:

```bash
F01_GEOMETRIAS_DIR=/ruta/distritos-f01 npm run test:geometrias:e2e
```

Requiere Chromium y usa `4187/18080/18090`. Exige catálogo inicial sin límites y cero zonas; no apuntarlo a una base de trabajo. Capturas y resultados en `test-results/geometrias/`, fuera de Git. Criterios y evidencia en ES-F01-13 a ES-F01-16 de Specs. La cotización de Marketplace/Chatbot conserva su contrato.

## Pipeline CI/CD

El [workflow](./.github/workflows/ci.yaml) prueba y construye ambas apps e incluye la revisión de seguridad (dependencias npm, firmas del registro, secretos y código con CodeQL). En `main`, Vercel puede promoverlas a producción con el check `CI frontend verde` cuando Deployment Checks está configurado. El workflow verifica las URLs publicadas. Los pasos para configurar Vercel, CORS y las variables están en la [guía de despliegue](./docs/pruebas-y-despliegue.md#despliegue-en-vercel).

## Guías y contribuciones

- [Pruebas locales de F-01](./docs/F-01-PruebasLocales.md) y [programación F-02](./docs/F-02-ProgramacionAsignacion.md).
- [Consulta de incidencias F-04](./docs/ES-F04-01-ConsultarEntregasFallidas.md) y [recepción en centro](./docs/ES-F04-03-ConfirmarRecepcionPaquete.md).
- [Catálogos de flota F-05](./docs/F-05-GestionRepartidoresFurgonetas.md) y [jornadas F-06](./docs/F-06-JornadasMonitoreo.md).
- [Especificaciones y contratos](https://github.com/Taller-SW-Web/G2-Despacho-Specs), [reglas de trabajo](./AGENTS.md) e [historial de entregas](./CHANGELOG.md).
