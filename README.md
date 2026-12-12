# Tienda LoVe

Catálogo e inventario del negocio en Lit, TypeScript, Vite y Firebase. El repositorio de Inventario HL se conserva como referencia.

## Acceso y operación

- El [catálogo](https://tienda.hectorrlove.com/) conserva enlaces de la forma `/products/:id`. Las consultas se abren en WhatsApp. La venta se registra de manera presencial.
- El [panel](https://tienda.hectorrlove.com/admin) requiere Google y el permiso de administrador. La navegación pública no anuncia este acceso.
- Antes de vender un artículo migrado, entra a Inventario, selecciona Ajustar y registra la existencia física. La disponibilidad anterior se conserva hasta este primer conteo. Actualiza el costo inicial en Productos.
- En Productos, captura las existencias iniciales por variante y registra al menos una unidad para guardar. En Inventario, las entradas suman piezas y los conteos fijan el total. El historial registra el tipo de movimiento automáticamente.
- El catálogo muestra los productos publicados que tienen existencias y pertenecen a una categoría activa. Al agotarse la última unidad, el producto se oculta hasta que vuelva a haber existencias.
- Las ventas de contado admiten público general. El crédito exige cliente. Los abonos se aplican al saldo global. Las devoluciones restituyen unidades y primero reducen la deuda. El excedente es un reembolso que se entrega en persona. El sistema solo registra el importe.
- Los indicadores del día y del mes muestran ventas brutas en horario de Ciudad de México. Los importes se almacenan en centavos. Archivar conserva las referencias del historial.

## Instalación

Usa Node 22.12+ o 24, Corepack, pnpm 11.1.2 y npm para la carpeta de funciones de Node 22. Para emuladores instala Firebase CLI, Java 21+ y Chrome.

```sh
corepack pnpm install --frozen-lockfile
npm ci --prefix functions
corepack pnpm test
corepack pnpm run test:emulators
corepack pnpm run build
```

La suite de emuladores usa el proyecto ficticio `demo-tienda`, datos desechables y Chrome sin interfaz. Comprueba las reglas, el acceso por Google simulado, la concurrencia, los movimientos y los diseños de 390, 820 y 1366 px. La compilación de pruebas queda en `.firebase/test-dist` y no sustituye la de producción.

Para desarrollo conectado, copia `.env.example` a `.env.local` y completa los datos del proyecto y `VITE_WHATSAPP_NUMBER` en formato internacional solo con dígitos. Ejecuta `corepack pnpm run dev`. Esta modalidad usa las bases configuradas, incluidas escrituras reales si inicias sesión como administrador. Las variables VITE son públicas. Nunca incluyas credenciales administrativas en ellas.

## Acceso administrativo y seguridad

La cuenta debe iniciar sesión al menos una vez con Google. Desde un equipo autorizado se puede otorgar el permiso con el UID real de Firebase Auth.

```sh
GOOGLE_APPLICATION_CREDENTIALS=./secrets/service-account.json corepack pnpm run set-admin -- UID
```

La cuenta debe salir e iniciar sesión nuevamente. El script mantiene los demás permisos. El cliente nunca escribe directamente en Realtime Database. Las reglas solo permiten leer `shop/public` de forma anónima y `shop/private` con la declaración `admin: true`. Las rutas antiguas quedaron cerradas.

La función `shopCommand` valida la operación, identifica reintentos mediante un ID de solicitud y usa una transacción en `shop` para actualizar saldos, movimientos, existencias y la proyección pública. La proyección enumera explícitamente los campos permitidos. Esta solución está pensada para una tienda pequeña. Si aumenta el historial, revisa el tamaño de la transacción y del panel antes de escalar.

Las fotos originales se guardan en Storage bajo `private/`. El panel admite JPEG, PNG, AVIF o WebP de hasta 5 MB. La función `catalogPhoto` comprueba que la portada siga publicada antes de servir `/media/:id/:photo`. Las fotos antiguas se preservan. Las URL de descarga con token compartidas antes de la migración pueden seguir funcionando.

## Migración y respaldo

El comando lee Firebase con el archivo de credenciales local en `secrets/` o la ruta de `GOOGLE_APPLICATION_CREDENTIALS`. Por defecto simula sin escribir. La inicialización conserva los IDs, copia las imágenes y verifica sus sumas de comprobación. No sobrescribe una tienda ya inicializada.

```sh
corepack pnpm run migrate
corepack pnpm run migrate --apply
corepack pnpm run migrate --legacy=/ruta/resultado.json
```

Para incorporar un respaldo del inventario anterior, revisa primero la simulación y agrega `--apply` únicamente cuando corresponda. El importador admite el JSON de categoria, productos, clientes, ventas, detalleVentas y pagos. Verifica claves, subtotales, pagos repetidos y saldo por cliente. Considera las ventas históricas cargos al cliente y las existencias un conteo final. Deja los artículos históricos ocultos. No importa devoluciones sin correspondencia definida. Mantén los respaldos de `secrets/pre-shop-*.json` fuera del control de versiones.

## Ramas y publicación

El trabajo diario parte de `develop`, la rama predeterminada. Abre los pull requests de cambios hacia esa rama. Para publicar, revisa la vista previa y abre un pull request de `develop` a `main`. Conserva el historial al integrar las dos ramas.

GitHub exige un pull request para integrar a `main`, incluso a los administradores. La rama de origen debe estar actualizada con `main` y pasar la comprobación «Compilación y pruebas». No se exige la aprobación de otra persona. Los pushes forzados y la eliminación de `main` están bloqueados.

| Evento | Qué ejecuta [GitHub Actions](https://github.com/sgtpepper91/catalogo-love/actions) |
| --- | --- |
| Pull request a `develop` o `main` | Valida los workflows, instala con archivos de bloqueo, compila y ejecuta pruebas unitarias, emuladores y Chrome sin credenciales de despliegue. |
| Push a `develop` | Tras validar, publica el sitio en el canal `develop` de Firebase Hosting. Omite cambios exclusivos de Markdown o `.github/`. La URL aparece en el registro del despliegue y caduca 30 días después de la última publicación. |
| Push a `main` con cambios del sitio | Publica la compilación verificada en producción y después crea una etiqueta UTC `vAAAAMMDDhhmmss` para el commit publicado. Cambios exclusivos de documentación o workflows no publican el sitio. |

La [vista previa de develop](https://tienda-virtual-68d1a--develop-7ebwyxf0.web.app/) consulta el catálogo real de `tienda-virtual-68d1a`. El workflow no añade el dominio temporal a los orígenes autorizados para iniciar sesión con Google. Prueba ventas, devoluciones y cambios de inventario en los emuladores para evitar afectar el negocio.

Los parámetros `VITE_*` de `.env.example` se configuran en los secretos de Actions y se incorporan al sitio público. Solo los flujos de push de Hosting pueden solicitar credenciales temporales mediante OpenID Connect. Ambos usan la misma identidad de publicación, por lo que los cambios en `.github/` requieren especial revisión. No se necesita la clave administrativa en GitHub.

El workflow de seguridad ejecuta CodeQL para JavaScript, TypeScript y GitHub Actions e informa sobre las dependencias en cada push a estas ramas, en los pull requests y semanalmente. Los avisos de dependencias se muestran en el resumen sin bloquear el despliegue.

## Cambios del backend

Las funciones y reglas se publican por separado tras validar su compatibilidad con el sitio. Los workflows no ejecutan migraciones.

```sh
firebase deploy --project tienda-virtual-68d1a --only functions:shopCommand,functions:catalogPhoto
firebase deploy --project tienda-virtual-68d1a --only database,storage
```

El CNAME `tienda` apunta a `tienda-virtual-68d1a.web.app` con proxy DNS desactivado en Cloudflare. Ante una incidencia, restaura la versión previa desde Hosting junto con las reglas compatibles. Conserva los movimientos nuevos y concilia los cambios antes de restaurar datos.
