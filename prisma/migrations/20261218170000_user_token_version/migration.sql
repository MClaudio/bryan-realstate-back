-- Versión de sesión: al cambiar/restablecer la contraseña o desactivar al usuario se incrementa
-- y los tokens emitidos antes dejan de valer.
ALTER TABLE "users" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;
