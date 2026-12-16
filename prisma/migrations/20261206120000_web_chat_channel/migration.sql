-- Chat de la página web: bandeja "Website" de Chatwoot atendida por el agente IA de clientes.
ALTER TYPE "LeadChannel" ADD VALUE IF NOT EXISTS 'WEB_CHAT';
ALTER TYPE "IdentityKind" ADD VALUE IF NOT EXISTS 'WEB_VISITOR';
