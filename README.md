# TCG Store — Frontend

Aplicación web de TCG Store en **React 19 + TypeScript + Vite**, publicada en **Vercel**. El login es con **Amazon Cognito** (OAuth 2.0 / OIDC, Authorization Code) y **todas** las llamadas van al **API Gateway**, nunca directo a la EC2.

La documentación completa del sistema (contexto, RF, RNF, historias de usuario, flujos y C4 nivel 2) está en el repositorio de la API: **TCGstore-BFF / docs**.

## Funcionalidades por rol

| Ruta | Pantalla | Rol |
|---|---|---|
| `/catalogo` | Catálogo con búsqueda y filtros | Todos |
| `/inventario` | Crear y editar cartas | Admin, Colaborador |
| `/admin` | Estadísticas, eliminar cartas, **Generar informe** | Admin |
| `/carrito` | Carrito y **Confirmar compra** | Cliente |
| `/mis-compras` | **Mis compras**: estado de cada compra, del pago y del inventario, con actualización automática | Cliente |
| `/no-autorizado` | Aviso de permisos | — |

El front oculta lo que el rol no puede hacer, pero la autorización real la hace la API.

## C3 — Componentes

```mermaid
flowchart TD
    U[Usuario] --> MAIN[main.tsx<br/>AuthProvider de react-oidc-context<br/>configuración de Cognito]
    MAIN --> APP[App.tsx<br/>estados de login + rutas]

    subgraph CTX[Estado global · context/]
        CARDS[CardsContext<br/>catálogo y CRUD]
        CART[CartContext<br/>carrito en memoria]
    end

    subgraph UI[Presentación]
        LAYOUT[layouts/DashboardLayout<br/>TopBar + menú por rol]
        GUARD[routes/ProtectedRoute<br/>+ hooks/useUserRoles]
        PAGES[pages/<br/>Catalog · Inventory · Admin · Cart · MyOrders]
        COMP[components/<br/>CardGrid · CardTile · CardFormPanel · LoginPanel]
    end

    subgraph API[Acceso a la API · api/]
        A1[cardsApi.ts]
        A2[informesApi.ts]
        A3[comprasApi.ts]
    end

    APP --> CTX --> LAYOUT --> GUARD --> PAGES --> COMP
    CARDS --> A1
    PAGES --> A2 & A3
    MAIN <-->|OAuth 2.0 / OIDC| COG[Amazon Cognito]
    A1 & A2 & A3 -->|HTTPS + Bearer JWT<br/>VITE_API_BASE_URL| GW[API Gateway]
```

| Capa | Archivos | Responsabilidad |
|---|---|---|
| **Arranque / Auth** | `main.tsx`, `App.tsx`, `components/AuthShell`, `LoginPanel` | Configura Cognito, maneja carga, error y login, define las rutas. |
| **Rutas y roles** | `routes/ProtectedRoute.tsx`, `hooks/useUserRoles.ts` | Lee `cognito:groups` del token y protege cada ruta. |
| **Estado** | `context/CardsContext.tsx`, `context/CartContext.tsx` | Catálogo compartido (con recarga después de una compra) y carrito. |
| **Páginas** | `pages/*.tsx` | Una pantalla por ruta. |
| **Componentes** | `components/*.tsx` | Piezas reutilizables (grilla, tarjeta, formulario). |
| **API** | `api/*.ts`, `config.ts` | Única capa que hace `fetch`; agrega `Authorization: Bearer` y traduce errores a mensajes legibles. |
| **Tipos** | `types.ts` | Contratos que reflejan los DTO de la API (`Card`, `Compra`…). |

## Flujo de compra (Evaluación 3)

1. En **Carrito**, el Cliente pulsa **Confirmar compra**.
2. `comprasApi.crearCompra()` envía `POST /api/compras` con solo `{cardId, quantity}` (el precio lo pone la API).
3. La API responde **202**; el carrito se vacía y se abre **Mis compras** con la compra nueva destacada.
4. **Mis compras** llama a `GET /api/compras/mias` cada 3 s mientras haya compras "Procesando" (hasta 1 minuto), y muestra el estado del 💳 pago y del 📦 inventario a medida que los consumers de Kafka terminan.
5. Al terminar, se recarga el catálogo (el stock cambió).

Si no hay stock suficiente, la API responde 409 y el mensaje aparece sobre el botón.

Los informes y las compras usan el `id_token` (trae el `email` del usuario); el catálogo usa el `access_token`.

## Contratos usados

| Operación | Método y ruta | Respuesta |
|---|---|---|
| Listar / crear / editar / eliminar cartas | `GET/POST /api/cards`, `PUT/DELETE /api/cards/{id}` | 200 / 201 / 204 |
| Generar informe | `POST /api/informes/generar` | 202 `{informeId}` |
| Confirmar compra | `POST /api/compras` | 202 `{compraId, status, total}` · 409 · 503 |
| Mis compras | `GET /api/compras/mias` | 200 `Compra[]` |

## Configuración

```powershell
npm ci
Copy-Item .env.example .env.local   # completar con los valores del ambiente
npm run dev
```

| Variable | Valor |
|---|---|
| `VITE_COGNITO_AUTHORITY` | `https://cognito-idp.us-east-1.amazonaws.com/<user-pool-id>` |
| `VITE_COGNITO_CLIENT_ID` | Client ID del App client (SPA) |
| `VITE_API_BASE_URL` | URL del API Gateway, sin `/` final |

En **Vercel**: Settings → Environment Variables con los mismos nombres, y volver a desplegar después de cambiarlas (Vite las incorpora al compilar). Las variables `VITE_*` quedan visibles en el navegador: nunca pongas ahí secretos (ni el API Token del Gateway).

| Comando | Uso |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Revisión de TypeScript + build a `dist/` |
| `npm run lint` | oxlint |

## Despliegue

Vercel despliega automáticamente cada push a `main` (CI/CD de Vercel). `vercel.json` redirige todas las rutas a `index.html` para que funcionen las rutas de React Router al recargar.

## Problemas frecuentes

| Síntoma | Revisar |
|---|---|
| Error al iniciar sesión | Authority, client ID y callback URL en Cognito |
| Error CORS | Origen exacto de Vercel en el CORS del API Gateway |
| 401 / 403 | Token vencido (volver a entrar) o grupo del usuario |
| "No se pudo enviar la compra…" (503) | Kafka en la EC2 (`docker compose ps` en `~/tcgstore-kafka`) |
| La compra queda en "Procesando" | Consumers de pago en la EC2 (`docker logs consumer-pago-cobro`) |
