## 1. Architecture design

```mermaid
graph TD
  A[User Browser] --> B[React Frontend v19.2]
  B --> C[NestJS Backend v11.1.13]
  C --> D[PostgreSQL Database]
  C --> E[Amazon S3 Storage]
  C --> F[Prisma ORM]
  
  subgraph "Frontend Layer"
    B
  end
  
  subgraph "Backend Layer"
    C
    F
  end
  
  subgraph "Data Layer"
    D
  end
  
  subgraph "Storage Layer"
    E
  end
```

## 2. Technology Description

* Frontend: React\@19.2 + React Router\@6 + TailwindCSS\@3 + Axios

* Initialization Tool: vite-init

* Backend: NestJS\@11.1.13 + Prisma\@5 + PostgreSQL

* Storage: Amazon S3 for file management

* Authentication: JWT tokens with interceptors

## 3. Route definitions

| Route                   | Purpose                         |
| ----------------------- | ------------------------------- |
| /                       | Home page, landing page pública |
| /propiedades            | Property listing page           |
| /contacto               | Contact form page               |
| /login                  | Authentication page             |
| /dashboard              | Main admin dashboard            |
| /usuarios               | User management CRUD            |
| /clientes               | Client management CRUD          |
| /propiedades/gestion    | Property management CRUD        |
| /configuracion          | Company settings page           |
| /archivos               | File manager catalog            |
| /restablecer-contrasena | Password recovery page          |

## 4. API definitions

### 4.1 Authentication API

```
POST /api/auth/login
```

Request:

| Param Name | Param Type | isRequired | Description           |
| ---------- | ---------- | ---------- | --------------------- |
| username   | string     | true       | Usuario (solo letras) |
| password   | string     | true       | Contraseña            |

Response:

| Param Name    | Param Type | Description                   |
| ------------- | ---------- | ----------------------------- |
| access\_token | string     | JWT token para autenticación  |
| refresh\_token | string     | JWT token para renovar sesión |
| user          | object     | Datos del usuario autenticado |
| first\_login  | boolean    | Indica si es primer ingreso   |

```
POST /api/auth/refresh
```

Request:

| Param Name      | Param Type | isRequired | Description                 |
| --------------- | ---------- | ---------- | --------------------------- |
| refresh\_token  | string     | true       | Token de renovación de JWT  |

Response:

| Param Name     | Param Type | Description                          |
| -------------- | ---------- | ------------------------------------ |
| access\_token  | string     | Nuevo JWT token para autenticación   |
| refresh\_token | string     | Nuevo token de renovación (rotación) |

#### Flujo de sesión (expiración / refresh)

- El backend valida JWT con `ignoreExpiration: false` y responde `401 Unauthorized` cuando el token está expirado.
- El frontend adjunta `Authorization: Bearer <token>` en cada request.
- Ante `401` en cualquier request no-auth, el cliente intenta `POST /api/auth/refresh` una sola vez y reintenta la request original con el nuevo `access_token`.
- Si el refresh falla o no existe `refresh_token`, se limpian credenciales del storage y se redirige inmediatamente a `/admin/login` mostrando una notificación de sesión expirada.
- Para evitar loops, no se reintenta en rutas de auth (`/auth/login`, `/auth/refresh`, etc.) y cada request se reintenta como máximo una vez.

### 4.2 User Management API

```
GET /api/users
POST /api/users
PUT /api/users/:id
DELETE /api/users/:id
```

User Entity:

| Field     | Type   | Required | Description                 |
| --------- | ------ | -------- | --------------------------- |
| firstName | string | true     | Nombre del usuario          |
| lastName  | string | true     | Apellido del usuario        |
| username  | string | true     | Usuario único (solo letras) |
| email     | string | true     | Correo electrónico          |
| password  | string | true     | Contraseña (hash)           |
| phone     | string | false    | Teléfono (13 dígitos)       |
| address   | string | false    | Dirección                   |
| ruc       | string | true     | RUC (13 dígitos)            |
| type      | enum   | true     | ADMIN, ACCOUNTING, EMPLOYEE |
| hasChangedDefaultPassword | boolean | false | Indica si cambió la contraseña por defecto |
| <br />    | <br /> | <br />   | <br />                      |

### 4.3 Property Management API

```
GET /api/properties
POST /api/properties
PUT /api/properties/:id
DELETE /api/properties/:id
GET /api/properties/public
```

Property Entity:

| Field            | Type      | Required | Description                        |
| ---------------- | --------- | -------- | ---------------------------------- |
| code             | string    | true     | Código único de propiedad          |
| address          | string    | true     | Dirección completa                 |
| locationUrl      | string    | true     | URL de ubicación maps              |
| constructionArea | number    | true     | Área construida en m²              |
| landArea         | number    | true     | Área de terreno en m²              |
| hasBasicServices | boolean   | true     | Tiene servicios básicos            |
| basicServices    | string\[] | true     | Array de servicios disponibles     |
| propertyType     | enum      | true     | Casa, Terreno, Departamento, etc   |
| latitude         | number    | true     | Coordenada latitud                 |
| longitude        | number    | true     | Coordenada longitud                |
| topography       | enum      | true     | Plano, Semiplano, Pendiente, Mixto |
| zone             | enum      | true     | Rural, Urbano, Urbanización        |
| price            | number    | true     | Precio de venta                    |
| minPrice         | number    | true     | Precio mínimo                      |
| commission       | number    | true     | Porcentaje de comisión             |
| status           | enum      | true     | Nuevo, Negociación, Vendido        |
| advisorId        | uuid      | true     | ID del asesor (usuario)            |
| isPublic         | boolean   | true     | Visible en página pública          |

## 5. Server architecture diagram

```mermaid
graph TD
  A[Client / Frontend] --> B[Auth Controller]
  A --> C[User Controller]
  A --> D[Property Controller]
  A --> E[Client Controller]
  A --> F[File Controller]
  
  B --> G[Auth Service]
  C --> H[User Service]
  D --> I[Property Service]
  E --> J[Client Service]
  F --> K[File Service]
  
  G --> L[Prisma Repository]
  H --> L
  I --> L
  J --> L
  K --> M[S3 Service]
  
  L --> N[(PostgreSQL)]
  M --> O[Amazon S3]
  
  subgraph "Controllers Layer"
    B
    C
    D
    E
    F
  end
  
  subgraph "Services Layer"
    G
    H
    I
    J
    K
  end
  
  subgraph "Repository Layer"
    L
    M
  end
```

## 6. Data model

### 6.1 Data model definition

```mermaid
erDiagram
  USER ||--o{ PROPERTY : advises
  USER ||--o{ CLIENT : manages
  USER {
    uuid id PK
    string firstName
    string lastName
    string username UK
    string email UK
    string passwordHash
    string phone
    string address
    string ruc UK
    enum type
    boolean hasChangedDefaultPassword
    timestamp createdAt
    timestamp updatedAt
  }
  
  CLIENT ||--o{ PROPERTY : interests
  CLIENT {
    uuid id PK
    string firstName
    string lastName
    string email
    string passwordHash
    string phone
    string address
    string ruc
    date birthDate
    uuid userId FK
    boolean lastLogin
    timestamp createdAt
    timestamp updatedAt
  }
  
  PROPERTY ||--o{ FILE : has_images
  PROPERTY ||--o{ FILE : has_documents
  PROPERTY {
    uuid id PK
    string code UK
    string address
    string locationUrl
    float constructionArea
    float landArea
    boolean hasBasicServices
    json basicServices
    text features
    enum propertyType
    integer constructionYears
    float latitude
    float longitude
    enum topography
    enum zone
    integer cityTime
    text observations
    enum status
    uuid advisorId FK
    string owner
    decimal price
    decimal maxPrice
    decimal minPrice
    decimal commission
    decimal salePrice
    boolean isPublic
    string facebookUrl
    string tiktokUrl
    string instagramUrl
    string youtubeUrl
    timestamp createdAt
    timestamp updatedAt
  }
  
  FILE {
    uuid id PK
    string originalName
    string fileName
    string path
    integer size
    string description
    timestamp createdAt
    timestamp updatedAt
  }
  
  CONFIGURATION {
    uuid id PK
    uuid logoId FK
    string companyName
    string businessName
    string ruc
    string phone
    string email
    string facebookProfile
    string instagramProfile
    string youtubeProfile
    string whatsappLink
    timestamp createdAt
    timestamp updatedAt
  }
```

### 6.2 Data Definition Language

```sql
-- User Table
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  phone VARCHAR(13),
  address TEXT,
  ruc VARCHAR(13) UNIQUE NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('ADMIN', 'ACCOUNTING', 'EMPLOYEE')),
  has_changed_default_password BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Client Table
CREATE TABLE clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(255),
  password_hash VARCHAR(255),
  phone VARCHAR(13) NOT NULL,
  address TEXT,
  ruc VARCHAR(13),
  birth_date DATE,
  user_id UUID REFERENCES users(id),
  last_login BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Property Table
CREATE TABLE properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL,
  address TEXT NOT NULL,
  location_url TEXT NOT NULL,
  construction_area DECIMAL(10,2) NOT NULL,
  land_area DECIMAL(10,2) NOT NULL,
  has_basic_services BOOLEAN DEFAULT false,
  basic_services JSON NOT NULL,
  features TEXT,
  property_type VARCHAR(50) NOT NULL CHECK (property_type IN ('Casa', 'Terreno', 'Casa y terreno', 'Departamento', 'Finca', 'Lote')),
  construction_years INTEGER,
  latitude DECIMAL(10,8) NOT NULL,
  longitude DECIMAL(11,8) NOT NULL,
  topography VARCHAR(20) NOT NULL CHECK (topography IN ('Plano', 'Semiplano', 'Pendiente', 'Mixto')),
  zone VARCHAR(20) NOT NULL CHECK (zone IN ('Rural', 'Urbano', 'Urbanización')),
  city_time INTEGER,
  observations TEXT,
  status VARCHAR(20) DEFAULT 'Nuevo' CHECK (status IN ('Nuevo', 'Negociación', 'Vendido')),
  advisor_id UUID NOT NULL REFERENCES users(id),
  owner VARCHAR(255),
  price DECIMAL(12,2) NOT NULL,
  max_price DECIMAL(12,2),
  min_price DECIMAL(12,2) NOT NULL,
  commission DECIMAL(5,2) NOT NULL,
  sale_price DECIMAL(12,2),
  is_public BOOLEAN DEFAULT true,
  facebook_url TEXT,
  tiktok_url TEXT,
  instagram_url TEXT,
  youtube_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- File Table
CREATE TABLE files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_name VARCHAR(255) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  path TEXT NOT NULL,
  size INTEGER NOT NULL,
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Configuration Table
CREATE TABLE configurations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  logo_id UUID REFERENCES files(id),
  company_name VARCHAR(255) NOT NULL,
  business_name VARCHAR(255) NOT NULL,
  ruc VARCHAR(13) NOT NULL,
  phone VARCHAR(13) NOT NULL,
  email VARCHAR(255),
  facebook_profile TEXT,
  instagram_profile TEXT,
  youtube_profile TEXT,
  whatsapp_link TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Property Files Junction Table
CREATE TABLE property_files (
  property_id UUID REFERENCES properties(id),
  file_id UUID REFERENCES files(id),
  file_type VARCHAR(20) NOT NULL CHECK (file_type IN ('image', 'document')),
  PRIMARY KEY (property_id, file_id)
);

-- Create indexes
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_clients_email ON clients(email);
CREATE INDEX idx_properties_code ON properties(code);
CREATE INDEX idx_properties_advisor ON properties(advisor_id);
CREATE INDEX idx_properties_status ON properties(status);
CREATE INDEX idx_properties_public ON properties(is_public);

-- Grant permissions
GRANT SELECT ON users TO anon;
GRANT SELECT ON properties TO anon;
GRANT ALL PRIVILEGES ON users TO authenticated;
GRANT ALL PRIVILEGES ON clients TO authenticated;
GRANT ALL PRIVILEGES ON properties TO authenticated;
GRANT ALL PRIVILEGES ON files TO authenticated;
GRANT ALL PRIVILEGES ON configurations TO authenticated;
GRANT ALL PRIVILEGES ON property_files TO authenticated;
```
