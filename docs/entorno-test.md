# Entorno de test: bryan-test.ecuadev.com

Cada push a la rama `test` de **bryan-realstate-back** y **bryan-realstate-front** construye la imagen en GitHub Actions, la publica en GHCR con la etiqueta `:test` (y `:test-<sha>`) y llama al webhook de EasyPanel del servicio de test. Producción (`main`, `:latest`) no se toca.

```
push a test (back)  -> ghcr.io/mclaudio/bryan-realstate-back:test  -> bryan-backend-test
push a test (front) -> ghcr.io/mclaudio/bryan-realstate-front:test -> bryan-frontend-test -> https://bryan-test.ecuadev.com
                                                                         nginx: /api, /uploads, /public/files, /socket.io
                                                                         -> http://bryan-backend-test:3000
```

El frontend de test sale de la misma imagen que producción, con una diferencia: en el build, el workflow le pasa `BACKEND_HOST=bryan-backend-test` y el Dockerfile reescribe el `nginx.conf` para que todo apunte a ese servicio. Así el frontend de test no puede llamar por error al backend de producción.

## 1. Servicios en EasyPanel (una sola vez)

Créalos en el **mismo proyecto** que producción, para que se vean por la red interna.

| Servicio | Source (Docker Image) | Puerto | Dominio |
|---|---|---|---|
| `bryan-backend-test` | `ghcr.io/mclaudio/bryan-realstate-back:test` | 3000 | ninguno |
| `bryan-frontend-test` | `ghcr.io/mclaudio/bryan-realstate-front:test` | 80 | `bryan-test.ecuadev.com` (HTTPS) |

- Las credenciales del registry son las mismas de producción (PAT con `read:packages`), salvo que los paquetes sean públicos.
- El nombre `bryan-backend-test` tiene que coincidir con el host que usa nginx. Si EasyPanel le da otro nombre, guarda ese nombre en la variable de repo `BACKEND_HOST_TEST` del repo del front.
- Despliega primero el backend. Si nginx no encuentra `bryan-backend-test` al arrancar, el frontend no levanta.
- DNS: registro A/CNAME `bryan-test.ecuadev.com` hacia la VPS.

## 2. `.env` del backend de test (File Mount en `/app/.env`)

Parte de una copia del `.env` de producción y cambia al menos esto:

| Variable | Valor en test |
|---|---|
| `FRONT_URL` | `https://bryan-test.ecuadev.com` |
| `DATABASE_URL` | **otra base de datos** (p. ej. `realestate_test`). Al arrancar se ejecuta `prisma migrate deploy`. |
| `JWT_SECRET` | otro valor, para que los tokens de test no sirvan en producción |
| `CREDENTIALS_ENCRYPTION_KEY` | otra clave (las credenciales cifradas viven en la BD de test) |
| `AWS_BUCKET_NAME` | otro bucket o prefijo, para no mezclar archivos |
| `REDIS_*` | otra instancia o DB index, para no compartir caché ni colas |
| `GOOGLE_REDIRECT_URI` | URL de callback bajo `bryan-test.ecuadev.com`, también dada de alta en Google Cloud |
| `N8N_INTERNAL_URL` | n8n de test, o dejarlo sin configurar |
| `EVOLUTION_API_URL` / `EVOLUTION_API_KEY` | instancia de prueba, nunca el número real de los clientes |
| `LEAD_AGENT_ENABLED`, `LEAD_CAPTURE_ENABLED` | `false`, salvo que se pruebe justo eso |
| `CONTACTS_SYNC_CRON`, `RECOMMENDER_SYNC_ENABLED` | desactivar o espaciar si no hacen falta |
| `MAIL_FROM_NAME` / `COMPANY_NAME` | marcar como `[TEST]` para que se note en los correos |

## 3. Secrets y variables en GitHub

Van como secrets o variables del repo: Settings → Secrets and variables → Actions.

**bryan-realstate-back**

| Nombre | Tipo | Obligatorio |
|---|---|---|
| `EASYPANEL_DEPLOY_BACKEND_TEST_WEBHOOK` | secret | sí |

**bryan-realstate-front**

| Nombre | Tipo | Obligatorio |
|---|---|---|
| `EASYPANEL_DEPLOY_FRONTEND_TEST_WEBHOOK` | secret | sí |
| `VITE_API_URL_TEST` | secret | no. Vacío = rutas relativas, que es lo que se quiere aquí |
| `VITE_APP_NAME_TEST` | secret | no. Si falta, se usa `VITE_APP_NAME` |
| `BACKEND_HOST_TEST` | variable | no. Por defecto `bryan-backend-test` |

Si falta el webhook, el run falla en ese paso, pero la imagen `:test` ya quedó publicada.

## 4. Verificación automática

- **Front:** después del webhook, el workflow consulta `https://bryan-test.ecuadev.com/build-info.txt` durante 5 minutos como máximo, hasta que ve el SHA del commit.
- **Back:** consulta `https://bryan-test.ecuadev.com/api/`. Cualquier respuesta que no sea 502, 503 o 504 indica que nginx llega al backend.

Las dos comprobaciones solo dejan un *warning* si no se cumplen, porque el pull de EasyPanel puede tardar más que el runner.

Para relanzar un despliegue sin hacer push: Actions → workflow → **Run workflow** (`workflow_dispatch`).
