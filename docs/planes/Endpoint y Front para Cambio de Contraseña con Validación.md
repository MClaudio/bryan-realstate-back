## Backend
- Crear DTO ChangePasswordDto: { currentPassword: string; newPassword: string } con validaciones (min 6, no vacía)
- Añadir endpoint PATCH /api/users/:id/password protegido con JWT
- Lógica en UsersService:
  - Obtener usuario por id
  - Validar que el solicitante sea el mismo (sub) o tenga rol ADMIN
  - Comparar currentPassword con hash (bcrypt.compare). Si falla, 400/401
  - Hashear newPassword y actualizar password + hasChangedDefaultPassword=true
- Controlador: método updatePassword(id, dto, req) usando JwtAuthGuard
- Respuestas claras: 200 OK al cambiar, mensajes de error consistentes

## Autorización
- Permitir cambio a:
  - El propio usuario (id === req.user.sub)
  - ADMIN sobre cualquier usuario, sin requerir currentPassword (opcional: si req.user.type === ADMIN, se puede omitir currentPassword)

## Frontend
- Servicios API: función changeUserPassword(userId, { currentPassword, newPassword })
- UI en edición de usuario:
  - Sección "Cambiar contraseña" con inputs: contraseña actual, nueva, confirmar
  - Validaciones: nueva >= 6, coincidencia con confirmar
  - Botón "Actualizar contraseña" independiente del submit general
- Feedback con SweetAlert2:
  - Éxito: toastSuccess("Contraseña actualizada")
  - Error: alertError con mensaje devuelto por API

## Impacto en Archivos
- backend/src/users/dto/change-password.dto.ts (nuevo)
- backend/src/users/users.controller.ts (nuevo handler)
- backend/src/users/users.service.ts (nueva función changePassword)
- frontend/src/services/api.ts (nueva llamada o helper)
- frontend/src/pages/admin/users/UserFormPage.tsx (UI y manejo Swal)

## Pruebas
- Caso usuario propio: cambiar con currentPassword correcto → 200 y login con nueva funciona
- Caso currentPassword incorrecta → 400/401 con mensaje
- Caso ADMIN cambiando de otro usuario → 200 sin currentPassword (si se habilita bypass)
- Verificar flag hasChangedDefaultPassword=true tras cambio

¿Confirmas que implemente estos cambios (incluyendo bypass para ADMIN) y los deje funcionando end-to-end?