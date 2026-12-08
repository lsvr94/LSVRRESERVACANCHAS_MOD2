# ADR 0005: Índice RAG del código en TypeScript con un modelo multilingüe

**Estado:** Aceptado
**Fecha:** 2026-12-07

## Contexto
Los agentes encuentran código con grep, y funciona cuando se conoce la palabra exacta (`tarifaParaHora`). Falla con preguntas por tema ("¿qué cambios de estado se permiten?") cuando el código usa otras palabras (`TRANSICIONES`, `puedeCambiarEstado`). La clase propone un índice RAG con Chroma y el modelo *all-MiniLM-L6-v2*, en Python. Este proyecto es TypeScript, y el código y la documentación están en español.

## Decisión
- **Todo en TypeScript, sin servidores extra:** embeddings locales con `@huggingface/transformers` y el índice en un archivo JSON (`.indice/codigo.json`, fuera de git). Con unos cientos de fragmentos, comparar contra todos (similitud coseno) toma milisegundos; no hace falta una base vectorial.
- **Fragmentación** (`rag/fragmentar.ts`): una pieza por declaración de primer nivel de `.ts`/`.tsx` (con su JSDoc), usando el compilador de TypeScript, y una por sección de `.md`. Solo se indexan archivos que git conoce y no ignora: nunca entran `.env*`, `node_modules` ni `logs/`.
- **Modelo:** `Xenova/multilingual-e5-small` (384 dimensiones, cuantizado q8), elegido **midiendo** con `npm run rag:evaluar` (8 preguntas, mitad en español y mitad en inglés):

| Configuración | acierto@1 | acierto@3 |
|---|---|---|
| all-MiniLM-L6-v2 (el de la clase), una pieza por declaración | 3/8 | 3/8 |
| all-MiniLM-L6-v2 uniendo declaraciones pequeñas (8, 15 y 30 líneas) | 2/8 | 2–3/8 |
| **multilingual-e5-small, una pieza por declaración** | **5/8** | **6/8** |
| multilingual-e5-small uniendo declaraciones (15 líneas) | 5/8 | 5/8 |

- **Acceso del agente:** servidor MCP `reservas-contexto` (`mcp_servers/rag-server.ts`) con una sola herramienta de lectura, `buscar_codigo`, que devuelve como máximo 8 fragmentos.

## Consecuencias
- (+) Preguntas en español llegan al archivo correcto aunque no compartan palabras con el código.
- (+) Sin procesos extra (sin Docker de Chroma); el índice se borra y se regenera en unos 12 s.
- (−) El índice **no se actualiza solo**: hay que correr `npm run rag:indexar` tras cambios importantes.
- (−) Sigue fallando cuando la pregunta y el código usan palabras distintas para lo mismo ("precio" frente a "tarifa"); ahí grep o una búsqueda híbrida es mejor. RAG complementa a grep, no lo reemplaza.
- (−) Las migraciones `.sql` aún no se indexan (donde vive, por ejemplo, el índice anti-choque).
- (−) Primera ejecución: descarga unos 120 MB del modelo a la caché de `node_modules`.

## Alternativas consideradas
- **Chroma en Docker con el cliente JS:** más fiel a la clase, pero agrega un proceso que levantar y mantener sin ganar precisión.
- **pgvector en el Postgres de Supabase:** mezclaría el índice del código con los datos del negocio y obligaría a los servidores MCP a hablar con la base (ADR-0004 lo limita a un rol de solo lectura).
- **Modelo por API de un proveedor:** mejor calidad multilingüe, pero el código saldría de la máquina y tendría costo por token.
