## 1. Product Overview
Panel de administración completo para inmobiliaria con arquitectura público/privado. Permite gestionar usuarios, clientes, propiedades y configuración empresarial con interfaz moderna y funcionalidad completa de CRUD.

Diseñado para administradores de inmobiliarias que necesitan control total sobre sus operaciones, propiedades y clientes en una plataforma centralizada.

## 2. Core Features

### 2.1 User Roles
| Role | Registration Method | Core Permissions |
|------|---------------------|------------------|
| Admin | Internal creation by super admin | Full system access: CRUD users, clients, properties, settings |
| Accounting | Admin invitation | Manage financial data, view reports, limited user management |
| Employee | Admin invitation | View and manage assigned properties, basic client interaction |
| Client | Public registration | View public properties, contact agents, save favorites |

### 2.2 Feature Module
El panel de administración incluye las siguientes páginas principales:

**Público:**
1. **Página de Inicio**: Hero section, propiedades destacadas, información de contacto
2. **Página de Propiedades**: Listado de propiedades públicas, filtros por tipo y ubicación
3. **Página de Contacto**: Formulario de contacto, información de la empresa
4. **Página de Login**: Acceso para administradores y empleados

**Privado:**
1. **Dashboard**: Métricas principales, resumen de actividad
2. **Gestión de Usuarios**: CRUD completo de usuarios del sistema
3. **Gestión de Clientes**: CRUD de clientes, historial de interacciones
4. **Gestión de Propiedades**: CRUD de propiedades con formulario por tabs
5. **Configuración Empresarial**: Parámetros de la empresa, redes sociales
6. **Catálogo de Archivos**: Gestión de imágenes y documentos
7. **Restaurar Contraseña**: Recuperación de acceso por email

### 2.3 Page Details
| Page Name | Module Name | Feature description |
|-----------|-------------|---------------------|
| Home page | Hero section | Presenta imagen principal con texto destacado, botón de acción a propiedades |
| Home page | Featured properties | Muestra grid de 6 propiedades destacadas con imagen, precio y ubicación |
| Home page | Company info | Sección con información de servicios, misión y valores de la inmobiliaria |
| Properties page | Property list | Lista paginada de propiedades con filtros por tipo, precio, ubicación |
| Properties page | Property cards | Tarjetas con imagen principal, precio, dirección, tipo y estado |
| Contact page | Contact form | Formulario con nombre, email, teléfono, mensaje y envío a sistema |
| Login page | Authentication | Campos usuario/contraseña, validación y manejo de tokens JWT |
| Dashboard | Metrics cards | Muestra total clientes, usuarios, propiedades activas y vendidas |
| User management | User CRUD | Lista, crear, editar, desactivar usuarios con roles y permisos |
| Client management | Client CRUD | Gestión completa de clientes con datos de contacto y seguimiento |
| Property management | Property CRUD | Formulario por tabs: básicos, ubicación, precios, medios, publicación |
| Settings | Company config | Editar logo, nombre, datos de contacto y enlaces de redes sociales |
| File manager | File catalog | Subir, organizar y vincular imágenes/documentos a propiedades |

## 3. Core Process
**Flujo Público:** Usuario visita → Home → Propiedades/Contacto → Login

**Flujo Admin:** Login → Dashboard → Gestión de usuarios/clientes/propiedades → Configuración

**Flujo de Primera Vez:** Nuevo usuario → Login → Forzar cambio contraseña → Dashboard normal

```mermaid
graph TD
  A[Home Page] --> B[Properties Page]
  A --> C[Contact Page]
  A --> D[Login Page]
  D --> E[Dashboard]
  E --> F[User Management]
  E --> G[Client Management]
  E --> H[Property Management]
  E --> I[Settings]
  E --> J[File Manager]
  F --> K[First Login]
  G --> K
  H --> K
  K --> L[Force Password Change]
  L --> E
```

## 4. User Interface Design

### 4.1 Design Style
- **Colores primarios**: Azul profesional (#1E40AF) y blanco
- **Colores secundarios**: Gris neutral (#6B7280) y verde éxito (#10B981)
- **Estilo de botones**: Redondeados con sombra sutil, hover effects
- **Tipografía**: Inter para headers, Roboto para contenido
- **Layout**: Sidebar navigation para área privada, top navigation para público
- **Iconos**: Heroicons para consistencia y accesibilidad

### 4.2 Page Design Overview
| Page Name | Module Name | UI Elements |
|-----------|-------------|-------------|
| Home page | Hero section | Imagen fullscreen con overlay oscuro, título blanco grande, CTA button azul |
| Dashboard | Metrics | Cards con iconos, números grandes, colores según tipo de dato |
| Property form | Tabs navigation | 5 tabs: Basic, Location, Pricing, Media, Publishing con progress indicator |
| User list | Data table | Tabla con búsqueda, filtros, acciones por fila, paginación |
| Settings | Form sections | Formulario dividido en secciones con cards, preview de logo en tiempo real |

### 4.3 Responsiveness
Diseño desktop-first con adaptación completa a tablets y móviles. Menú hamburguesa para navegación móvil, formularios en columnas según tamaño de pantalla.