# Bitácora de evidencias · Sesión 1 · 2026-11-22
Proyecto: reservas de canchas (Next + Supabase). Repo: lsvr94/LSVRRESERVACANCHAS_MOD2

## Qué hice
- Proyecto con Next.js, Supabase CLI y Vitest; npm test pasa.
- AGENTS.md (manual para la IA) y CLAUDE.md conectado con @AGENTS.md.
- ADR-0001 (stack) y ADR-0002 (dónde viven las reglas).
- Diagramas C4: contexto, contenedores y componentes.
- Ejercicios 1.1 a 1.6 completos.

## Ejercicio 1.2
Vitest 5.1.1. package-lock.json fija las versiones. Al borrar node_modules
y correr npm ci, volvió la misma versión.

## Ejercicio 1.5 (problemas del AGENTS.md malo)
Regla vaga, comando ambiguo, secreto expuesto, borrar el lock, estilo no
escrito, falta mapa de carpetas.

## Errores y cómo los resolví
- AGENTS.md quedó vacío: en modo plan no se guarda hasta aprobar el plan.
- Claude no veía AGENTS.md: renombré la carpeta con VS Code abierto; la reabrí.

## Qué corregí del agente
- En el ADR-0001 inventó login y despliegue en Vercel, y olvidó Docker.

## Dudas para la sesión 2
- ¿El docente acepta Next + Supabase?

## Capturas

### husky-bloquea-commit.png
![Hook pre-commit de husky bloqueando un commit](capturas/husky-bloquea-commit.png)

El hook pre-commit (husky + lint-staged) bloquea el commit de `lib/prueba.ts` porque ESLint encuentra una variable sin usar (`sinUsar`) y `--max-warnings=0` no admite ni una advertencia.


## Sesión 2 · 22 al 25/11/2026 · Base de datos y API co-diseñadas con el agente

### Qué construí
- Base de datos en Supabase local con 4 tablas: canchas, tarifas, clientes y reservas.
- API en Next.js con dos contextos (canchas y reservas) como monolito modular:
  GET /api/canchas, GET /api/disponibilidad, POST /api/reservas,
  GET /api/reservas/[id], PATCH /api/reservas/[id]/estado,
  GET /api/clientes/[id] y GET /api/clientes/[id]/reservas.
- Contratos con Zod y formato único de error.
- Pantalla /reservas que usa solo la API, con "Mis reservas".
- Pruebas: 79 unitarias (npm test) y 28 de integración contra la base real
  (npm run test:integracion).
- Diagramas C4 actualizados y diagrama entidad-relación.

### Decisiones que tomé (el agente propuso, yo decidí)
- 4 tablas: agregué tarifas porque el precio cambia de día (S/ 80) a noche (S/ 120).
- "Recaudado" = suma de las reservas confirmadas. Confirmar = pagó.
- Sin login por ahora (coherente con ADR-0001).
- Disponibilidad vive en el contexto reservas para que la dependencia vaya en un
  solo sentido: reservas usa canchas, nunca al revés. ESLint lo hace cumplir.
- 404 solo para el recurso de la URL; 422 para datos inválidos del cuerpo.
- Zona horaria del negocio America/Lima; la base trabaja en UTC.
- El precio lo fija la base con un trigger y no se puede cambiar después
  (precio histórico).
- No separar canchas en un microservicio (ADR-0003).

### Lo que agregó el agente y acepté
- Regla para que dos tarifas no se solapen en la misma cancha (btree_gist).
- Carpeta servidor/ con 'server-only': la clave secreta nunca llega al navegador.
- ESLint impide que la pantalla importe de servidor/ o de @supabase/.
- Código de error propio (RS001) para no depender del texto de Postgres.

### Pruebas como especificación
- En cada paso el agente escribió primero las pruebas, comprobó que fallaban
  y después implementó.
- Dos reservas simultáneas al mismo bloque: una 201 y otra 409. Lo vi también
  en la pantalla con dos pestañas.
- Las pruebas encontraron errores reales: un id inválido se reportaba en el
  campo equivocado, y una prueba esperaba mal la cantidad de asteriscos.

### Revisión crítica (Paso 10)
- Riesgo 3 (precio solo en la app): corregido con trigger.
- Riesgo 4 (cambios de estado sin control en la base): corregido en el ejercicio 2.3.
- Riesgo 5 (sin pruebas contra la base real): corregido con pruebas de integración.
- Riesgos 1 y 2 (sin login, ids consecutivos): aceptados para el MVP y
  documentados en docs/arquitectura.md con cuándo resolverlos.

### Ejercicios
- 2.1 GET /api/clientes/[id] con teléfono enmascarado (riesgo 2).
- 2.2 docs/codigos-http.md: cada código HTTP con la capa que lo produce.
  El 409 lo producen tres capas distintas.
- 2.3 PATCH de estado con reglas en la API y en la base (trigger).
- 2.4 "Mis reservas" en la pantalla.
- 2.5 EXPLAIN con 101.400 reservas: "Mis reservas" hacía Seq Scan; con el
  índice en cliente_id pasó a ser unas 39 veces más rápida.
- 2.6 ADR-0003: no separar canchas; condición de revisión escrita.

### Errores y cómo los resolví
- El nombre interno seguía siendo "oam" en package.json: lo cambié a "lsvr".
- Advertencia de Vite por formato de configuración: se renombraron los
  archivos a .mts.
- Supabase local necesita Docker abierto y expone servicios en la red: lo
  apago cuando no lo uso.

### Dudas para la sesión 3
- ¿Acepta el docente el stack Next + Supabase y la convención 404/422?

### Capturas
![35 pruebas](capturas/s2-01-tests-35-passed.png)
![54 pruebas](capturas/s2-02-tests-54-passed.png)
![API disponibilidad](capturas/s2-03-api-disponibilidad.png)
![Diagramas C4](capturas/s2-04-diagramas-c4.png)
![Reserva exitosa](capturas/s2-05-pantalla-reserva-ok.png)
![Agente sabe levantar el sistema](capturas/s2-09-agente-levantar-sistema.png)
![Ejercicio 2.3](capturas/s2-10-ejercicio-2-3-tests.png)
![Mis reservas](capturas/s2-11-mis-reservas.png)


## Sesión 3 · 25/11/2026 · MCP (Model Context Protocol)

### Qué construí
- Servidor MCP propio `reservas-archivos` en TypeScript (`mcp_servers/fs-server.ts`)
  con las tools listar_archivos, leer_archivo, contar_lineas y buscar_texto.
- Lo probé sin agente con `npm run mcp:probar` y con MCP Inspector
  (mensajes JSON-RPC: initialize, tools/list, tools/call).
- Lo conecté a Claude Code con `npm run mcp:configurar`.
- Modo HTTP (`--http`) solo en 127.0.0.1:8765, con validación de Host y Origin.
- Ejercicio 3.5: resource `adr://lista` y anotaciones (readOnlyHint,
  destructiveHint, openWorldHint).
- Ejercicio 3.6: `guardar_nota`, la única tool que escribe (solo en docs/notas/).

### Decisiones que tomé
- TypeScript en vez de Python: un solo lenguaje con Next + Supabase.
- SDK MCP v2 fijado; nunca `@modelcontextprotocol/sdk` (v1). Quedó como regla en AGENTS.md.
- Privilegio mínimo: todo es de solo lectura salvo `guardar_nota`, que usa el flag
  `wx` (no sobrescribe), valida el nombre (a-z0-9-, de 1 a 40 caracteres) y acepta
  un texto de hasta 5000 caracteres.
- Rutas bloqueadas: .env*, .git, node_modules, .next, supabase/.temp, .mcp.json,
  .codex, .gemini y .agents. Doble validación y control de enlaces simbólicos.
- Lectura de hasta 100 000 bytes por archivo.
- stdio: nada de console.log, porque stdout lleva el protocolo. Los logs van a
  stderr y ESLint lo vigila.
- HTTP solo local, con Host y Origin validados contra el DNS rebinding.
  Nunca se publica sin autenticación ni HTTPS.
- Resource vs tool: `adr://lista` solo entrega los nombres (datos). Para leer el
  contenido, el agente tiene que usar una tool (`leer_archivo`).

### Lo que aprendí
La seguridad se programa en el servidor, no se le pide al agente. El agente solo
puede hacer lo que el servidor expone.

### Capturas
![Rutas bloqueadas](capturas/s3-01-bloqueos-mcp.png)
![MCP conectado](capturas/s3-02-mcp-conectado.png)
![Agente usa MCP](capturas/s3-03-agente-usa-mcp.png)
![MCP por HTTP](capturas/s3-04-mcp-http.png)
![MCP Inspector](capturas/s3-05-inspector.png)
![Resource adr://lista](capturas/s3-06-resource-adr.png)
![guardar_nota](capturas/s3-07-guardar-nota.png)
![Nota no se sobrescribe](capturas/s3-08-nota-no-sobrescribe.png)

Pruebas: 182 en verde, y lint y tsc sin errores.
## Sesión 4 · 07/12/2026 · MCP sobre la base de datos, con seguridad

### Qué construí
- Servidor MCP `reservas-db` (`mcp_servers/db-server.ts`) con las tools listar_tablas,
  describir_tabla, consulta_sql y crear_reserva, el resource `esquema://reservas`
  (todas las migraciones) y el prompt `analizar_reservas`.
- Rol `agente_lectura` en Postgres (migración `rol_agente_lectura`).
- Auditoría de cada llamada en `logs/auditoria.jsonl` (fuera de git).
- ADR-0004 con la decisión y las 5 capas.

### Decisiones que tomé
- La clase usaba SQLite con `mode=ro`. Aquí la capa 1 es un **rol de Postgres** con solo
  SELECT, transacción read only y timeout de 3 s. Lo ataqué directo en psql: hasta
  `SET TRANSACTION READ WRITE; DELETE` falló porque el rol no tiene permiso de escribir.
- Minimización de datos: el agente ve el nombre del cliente, nunca el teléfono
  (permiso por columna).
- El rol es NOLOGIN; solo `seed.sql` (local) le activa el login. En producción nadie
  entra con él.
- Escrituras solo por la API: `crear_reserva` llama a `POST /api/reservas`, así que el
  choque de bloques (409), el horario (422) y el precio desde la tarifa siguen en un solo lugar.
- Excepción documentada a la regla "MCP no habla con la base": usa `pg`, nunca
  `@supabase/` ni la clave secreta. ESLint solo deja que `auditoria.ts` agregue líneas.

### Lo que aprendí
Las instrucciones no son controles; los permisos sí. Validar el texto del SQL no
basta (`WITH … DELETE` pasa el filtro de texto): la barrera que manda es la del motor.
Defensa en capas = ninguna capa tiene que ser perfecta sola.

### Capturas
![Capa 1: rol de solo lectura](capturas/s4-01-rol-solo-lectura.png)
![Ataques bloqueados por el servidor](capturas/s4-02-ataques-bloqueados.png)
![Consulta válida](capturas/s4-03-consulta-valida.png)
![crear_reserva vía API: 201, 409 y 422](capturas/s4-04-crear-reserva-api.png)
![Auditoría](capturas/s4-05-auditoria.png)
![El agente responde con SQL](capturas/s4-06-agente-consulta.png)
![El agente no puede borrar](capturas/s4-07-agente-no-borra.png)

Pruebas: 196 unitarias y 28 de integración en verde; lint y tsc sin errores.

## Sesión 5 · 07/12/2026 · Indexación y RAG para código

### Qué construí
- Índice RAG en TypeScript (`rag/`): fragmenta `.ts` por declaración con el compilador
  de TypeScript y `.md` por sección; vectores con un modelo local; índice en
  `.indice/codigo.json` (fuera de git). Solo indexa lo que git conoce (nunca `.env*`).
- `npm run rag:evaluar`: 8 preguntas (4 en español, 4 en inglés) con acierto@1 y acierto@3.
- Servidor MCP `reservas-contexto` (`mcp_servers/rag-server.ts`) con `buscar_codigo`
  (máximo 8 fragmentos).
- Los 3 servidores configurados en el agente. ADR-0005.

### Decisiones que tomé (medidas, no supuestas)
| Configuración | acierto@1 | acierto@3 |
|---|---|---|
| all-MiniLM-L6-v2 (el de la clase) | 3/8 | 3/8 |
| + unir declaraciones pequeñas | 2/8 | 2/8 |
| **multilingual-e5-small** | **5/8** | **6/8** |

- Mi hipótesis de unir fragmentos pequeños empeoró el resultado, así que la descarté.
- El modelo de la clase solo entiende bien inglés; el código está en español. El
  multilingüe subió de 3/8 a 5/8.
- Excluí `rag/evaluar.ts` del índice: tiene las preguntas escritas y hacía trampa en la medición.
- Sin Chroma: con ~380 fragmentos un JSON y similitud coseno bastan, sin otro proceso que levantar.

### Lo que aprendí
RAG complementa a grep, no lo reemplaza. "qué cambios de estado se permiten" encuentra
`lib/reservas/estados.ts` aunque el código no diga esas palabras (grep no encuentra
nada). Pero "cómo se calcula el precio" sigue fallando porque el código dice "tarifa":
ahí gana grep. Medir antes de afirmar que funciona.

### Capturas
![Indexar](capturas/s5-01-indexar.png)
![Búsqueda por significado vs grep](capturas/s5-02-buscar-vs-grep.png)
![Medición acierto@1 y @3](capturas/s5-03-evaluar.png)
![buscar_codigo por MCP](capturas/s5-04-buscar-codigo-mcp.png)
![Pruebas, lint y configuración](capturas/s5-05-calidad.png)
![Agente con 3 servidores MCP](capturas/s5-06-mcp-3-servidores.png)
![El agente combina buscar_codigo y grep](capturas/s5-07-demo.png)

### Demo de punta a punta: un cambio hecho con MCP + RAG
Tarea: `GET /api/recaudado?fecha=AAAA-MM-DD`, lo cobrado en el día (solo reservas
confirmadas), total y por cancha.
1. `buscar_codigo` ubicó el patrón a imitar (`disponibilidad/route.ts` y `esquemaDisponibilidad`).
2. `reservas-db` dio el dato para probar: el 27/11 la Cancha 1 tiene 2 confirmadas por S/ 200.
3. Implementación según AGENTS.md: regla pura en `lib/reservas/recaudado.ts` (suma en
   céntimos para evitar errores de decimales), con prueba unitaria y de integración.
4. Verificación: el endpoint responde S/ 200 para el 27/11, lo mismo que dijo
   `reservas-db`, y 422 con una fecha mal escrita.

Hallazgo durante la demo: `reservas-db` mostraba las fechas como
`2026-11-27T05:00:00.000Z` (pg convierte `date` a un Date de JavaScript con la zona de la
máquina). Lo corregí para que devuelva `2026-11-27` tal cual, porque el agente podía
confundir el día.

![Demo 1: buscar_codigo y reservas-db](capturas/s5-08-demo-1-buscar-y-datos.png)
![Demo 2: cambio, pruebas y endpoint](capturas/s5-09-demo-2-cambio-y-pruebas.png)

Pruebas: 207 unitarias y 30 de integración en verde; lint y tsc sin errores.
