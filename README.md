# Tienda Virtual

Catalogo web para consultar productos disponibles de un negocio familiar. La app se construira con Lit, TypeScript y Firebase.

## Package manager

Este proyecto usa pnpm mediante Corepack.

```bash
corepack prepare pnpm@11.1.2 --activate
corepack pnpm install
```

Si el shim global de `pnpm` esta disponible en tu equipo, tambien puedes usar:

```bash
pnpm install
pnpm run dev
```

En este entorno, `corepack pnpm` funciona aunque `pnpm` no quedo disponible en PATH porque Corepack no pudo crear shims en `/usr/local/bin` sin permisos de sistema.

## Scripts

```bash
corepack pnpm run dev
corepack pnpm run typecheck
corepack pnpm run lint
corepack pnpm run build
```

## Stack

- Lit 3
- TypeScript
- Vite
- Firebase Realtime Database, Auth y Storage

## Firebase

Copia `.env.example` a `.env.local` y completa los valores del proyecto Firebase:

```bash
cp .env.example .env.local
```

La app espera estas variables:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_DATABASE_URL`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_WHATSAPP_NUMBER` opcional, en formato internacional sin espacios para mostrar el CTA de WhatsApp en detalle de producto.

El acceso admin usa custom claims con `admin: true`. Las reglas iniciales estan en `database.rules.json` y `storage.rules`.

El proyecto Firebase local esta vinculado en `.firebaserc` a `tienda-virtual-68d1a`.

```bash
firebase deploy --only database,storage
firebase database:set /categories firebase.seed.categories.json
```

Para asignar permisos de admin a un usuario de Firebase Auth:

```bash
mkdir -p secrets
GOOGLE_APPLICATION_CREDENTIALS=./secrets/service-account.json pnpm run set-admin -- <firebase-auth-uid>
GOOGLE_APPLICATION_CREDENTIALS=./secrets/service-account.json pnpm run set-admin -- --email user@example.com
```

El archivo `secrets/service-account.json` se descarga desde Firebase Console:
Project settings -> Service accounts -> Generate new private key. La carpeta `secrets/` esta ignorada por git.

Despues de asignar el claim, el usuario debe cerrar sesion y volver a iniciar sesion para recibir el token actualizado.

## Datos iniciales

Las categorias base estan definidas en `src/data/defaultCategories.ts`:

- Ropa
- Zapatos
- Bolsas
- Perfumes
- Accesorios

## Flujo operativo

1. Entrar a `/admin/login`.
2. Iniciar sesion con una cuenta que tenga custom claim `admin: true`.
3. Crear o editar productos con categoria, precio, disponibilidad, visibilidad y atributos.
4. Subir, reemplazar o quitar la imagen principal desde el formulario.
5. Marcar productos como destacados para mostrarlos primero en el catalogo.
6. Revisar el catalogo publico en `/` y el detalle en `/products/:id`.

## Deploy

```bash
pnpm run typecheck
pnpm run lint
pnpm run build
firebase deploy --only hosting
```

Para cambios de reglas:

```bash
firebase deploy --only database,storage
```
