# bryan-realstate-back

## Documentación

- Índice: [docs/README.md](docs/README.md).
- Este repositorio es **público**: no documentes aquí credenciales ni fallas de seguridad. Eso va en `bryan-agent` (privado).
- Skills del proyecto: `.agents/skills/`.

## graphify

Este repositorio tiene un grafo de conocimiento en `graphify-out/` (código y documentación, sin skills).

Instalación en una computadora nueva: `uv tool install graphifyy==0.9.13` y `graphify install`.

- Cuando el usuario escriba `/graphify`, usa la skill de graphify antes que nada.
- Para preguntas sobre el código, si existe `graphify-out/graph.json`, ejecuta primero `graphify query "<pregunta>"`. Usa `graphify path "<A>" "<B>"` para relaciones y `graphify explain "<concepto>"` para conceptos concretos.
- Lee `graphify-out/GRAPH_REPORT.md` solo para una revisión amplia de la arquitectura o si lo anterior no basta.
- Que `graphify-out/` tenga cambios sin commit es normal y no es motivo para no usarlo.
- Después de modificar código, ejecuta `graphify update .` (solo AST, sin costo de API).
