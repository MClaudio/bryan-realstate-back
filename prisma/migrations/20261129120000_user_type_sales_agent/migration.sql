-- Rol "Agente vendedor": en Citas ve por defecto sus citas y no puede cambiar el agente que atiende.
ALTER TYPE "UserType" ADD VALUE IF NOT EXISTS 'SALES_AGENT';
