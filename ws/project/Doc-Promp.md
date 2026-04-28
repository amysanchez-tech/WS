# Prompt Journal — QA Copilot · Beecker

---

# V1 — Primera entrega

---

## Stack y módulos usados

### Modelos de IA
| Modelo | Rol en el proyecto |
|---|---|
| **Claude Sonnet 4.6** | Construcción iterativa del prototipo (Claude Code) |
| **Claude Haiku 4.5** (`claude-haiku-4-5-20251001`) | Generación de casos GWT dentro del producto (feature real) |
| **Linear GraphQL API** | Fuente de verdad de issues, sub-issues, proyectos y estados en tiempo real |

### Librerías / Dependencias
| Módulo | Versión | Por qué se eligió |
|---|---|---|
| React | 18.3.1 (UMD) | Sin build step — carga directo desde CDN vía `<script>` |
| ReactDOM | 18.3.1 (UMD) | Renderizado en `#root` |
| Babel Standalone | 7.29.0 | Transpila JSX en el browser — cero configuración de webpack/vite |
| Express | 4.21.2 | Proxy backend para ocultar `LINEAR_API_KEY` y `ANTHROPIC_API_KEY` del cliente |
| dotenv | 16.4.7 | Lee las API keys desde `.env` en el servidor |
| Inter + JetBrains Mono | Google Fonts | Tipografía — Inter para UI, Mono para IDs y código |

### Convenciones Linear usadas
| Convención | Valor |
|---|---|
| Label para tests | `WORKSHOP-TEST` |
| Prefijo en título | `[TEST]` |
| Estado inicial de sub-issues | `TODO_STATUS_ID` |
| Formato descripción | `**DADO QUE** … \n\n**CUANDO** … \n\n**ENTONCES** …\n\n---\n**Explicación:** …` |

---

## Arquitectura real del proyecto

### Estructura de archivos
```
ws/
├── .env                    ← LINEAR_API_KEY + ANTHROPIC_API_KEY (nunca al cliente)
├── package.json            ← express + dotenv
├── server.js               ← proxy Node.js en puerto 3000 (/api/linear + /api/generate)
└── project/
    ├── QA Copilot Prototype.html   ← entry point, carga scripts en orden
    ├── icons.jsx           ← componentes SVG (I.Search, I.Refresh, I.Sparkles, etc.)
    ├── data.jsx            ← mock fallback: PROJECTS, ISSUES, GEN_CASES
    ├── linear.js           ← window.LinearAPI + window.LINEAR_CONSTANTS
    ├── screens.jsx         ← V1 ProjectSelector · V2 IssuesList · V3 IssueDetail
    ├── modal.jsx           ← AIModalFlow: Step1Config → Step2Generating → Step3Review
    └── app.jsx             ← router, estado global, integración Linear
```

### Orden de carga de scripts
```html
<script type="text/javascript" src="linear.js" />   ← 1. Sin Babel (define window.LINEAR_CONSTANTS)
<script type="text/babel"      src="icons.jsx" />   ← 2. Íconos SVG
<script type="text/babel"      src="data.jsx"  />   ← 3. Mock data global
<script type="text/babel"      src="screens.jsx"/>  ← 4. Pantallas (usa I.* y PROJECTS)
<script type="text/babel"      src="modal.jsx" />   ← 5. Modal de generación
<script type="text/babel"      src="app.jsx"   />   ← 6. Router (usa todo lo anterior)
```

### Flujo de datos completo
```
Browser
  ├─ fetch POST /api/linear   ←─ window.LinearAPI (linear.js)
  │         │
  │         ▼
  │   server.js → Linear GraphQL API → api.linear.app/graphql
  │         Authorization: LINEAR_API_KEY
  │
  └─ fetch POST /api/generate  ←─ Step2Generating (modal.jsx)
            │
            ▼
      server.js → Anthropic API → api.anthropic.com/v1/messages
            model: claude-haiku-4-5-20251001
            Authorization: ANTHROPIC_API_KEY
```

### Proyectos Linear conectados (v1)
| Tarjeta UI | Nombre en Linear | Project ID |
|---|---|---|
| Glendale Parade Store | Glendale Returns Automation | `57158f12-3595-430b-a733-4f8ee7dce8a6` |
| Somar | SOMAR - Elsa | `54683855-72ef-4675-a241-fc5188b3eb74` |
| Overall | Overall | `4c92251c-5ceb-46ae-89fa-0d885658b92e` |

### Persistencia de navegación
`localStorage` clave `qa_copilot_nav` guarda `{ view, projectId, selectedLinearId }` en cada cambio de vista. Al recargar, el `useEffect` de montaje restaura la vista y re-fetcha los datos desde Linear.

---

## Cómo funciona la generación de casos de prueba

### Flujo completo de una generación

```
Usuario abre un issue → hace clic en "Generar casos de prueba con IA"
         │
         ▼
    PASO 1 — Configuración (Step1Config)
    • El modal muestra los casos de prueba ya existentes en Linear (sub-issues con label WORKSHOP-TEST o prefijo [TEST])
    • El QA elige: modo AGREGAR (suma casos nuevos a los existentes) o REEMPLAZAR (archiva los existentes y crea nuevos)
    • Configura: número de casos (1–6), enfoque (happy path / edge cases / errores), contexto adicional opcional
         │
         ▼
    PASO 2 — Generación real con Claude Haiku 4.5 (Step2Generating)
    • Se envía POST /api/generate con: issueId, issueTitle, descripción limpia, enfoque, cantidad, casos existentes (para no repetir)
    • server.js construye el prompt y llama a api.anthropic.com/v1/messages
    • El modelo detecta automáticamente el dominio del issue y genera los casos adecuados
    • Si falla (sin API key o error de red), usa GEN_CASES como fallback local
         │
         ▼
    PASO 3 — Revisión (Step3Review)
    • El QA revisa los N casos generados antes de guardar
    • Puede expandir cada caso para ver DADO QUE / CUANDO / ENTONCES completo
    • Si el modo es REEMPLAZAR, el botón muestra "Archivar X existentes y crear Y nuevos"
         │
         ▼
    GUARDAR en Linear
    • Si modo REEMPLAZAR: se llama issueArchive por cada sub-issue existente
    • Se crea cada caso como sub-issue con: título [TEST] + título, label WORKSHOP-TEST, estado TODO, descripción en formato BDD + Explicación
    • Toast de confirmación aparece al terminar
```

### Lo que recibe el modelo (prompt simplificado)

**System prompt** (instrucciones fijas al modelo):
```
Eres un QA engineer senior especializado en BDD.

PASO 1 — Detecta el dominio leyendo título y descripción:
  INCOMING, VALIDATION, EXECUTION, PRESENTATION,
  FRONTEND, BACKEND, DISEÑO/UX, QA/TESTING, BUG

PASO 2 — Usa las reglas del dominio detectado:
  DISEÑO/UX   → verificaciones visuales (tipografía, color, layout, responsive)
  INCOMING    → ingesta de datos, fuente, formato, estado del receptor
  VALIDATION  → campo específico, valor concreto, mensaje de error exacto
  EXECUTION   → proceso nombrado, trigger, pasos, estado resultante
  PRESENTATION→ pantalla/reporte, formato de datos mostrados
  FRONTEND    → componente, interacción del usuario, reacción de la UI
  BACKEND     → endpoint, payload, respuesta HTTP, cambio en BD
  BUG         → condición que reproduce la falla, comportamiento correcto esperado

PROHIBIDO: frases genéricas como "el sistema responde correctamente",
"acción correspondiente", "estado esperado".

Devuelve exactamente N casos en JSON:
[{ "title", "given", "when", "then", "explanation" }]
```

**User prompt** (varía por issue):
```
Issue: SAAS-1234 — Nombre del issue
Descripción: <texto limpio sin markdown>
Contexto adicional: <texto libre del QA si lo ingresó>
Casos ya existentes (NO repetir): <lista de títulos>
Enfoque: flujo principal / casos límite / errores
Número de casos: 3
```

### Descripción de cada campo del caso generado

| Campo | Qué contiene |
|---|---|
| `title` | Nombre corto y específico del escenario |
| `given` | Estado exacto previo: rol del usuario, datos en sistema, condiciones |
| `when` | Acción concreta con elementos/valores específicos del issue |
| `then` | Resultado verificable y observable (mensaje, estado, cambio visible) |
| `explanation` | 2–3 oraciones para el dev/QA: qué riesgo cubre, qué criterio valida, qué verificar |

### Cómo se guarda en Linear

Cada caso se crea como sub-issue con:
```
Título:       [TEST] Nombre del caso
Label:        WORKSHOP-TEST
Estado:       TODO (bd9aae22-...)
Descripción:  **DADO QUE** ...
              **CUANDO** ...
              **ENTONCES** ...
              ---
              **Explicación:** párrafo para dev/QA
```

---

## Prompts que funcionaron (v1)

### ✅ Prompt 1 — Detección automática de dominio por tipo de issue
```
[system]
Detecta el dominio leyendo título y descripción:
INCOMING, VALIDATION, EXECUTION, PRESENTATION, FRONTEND, BACKEND, DISEÑO/UX, QA/TESTING, BUG
Aplica las reglas de generación correspondientes al dominio.
```
→ Para un issue de diseño: genera verificaciones de tipografía, color, layout. Nunca genera "$0 o negativo".
→ Para un issue de INCOMING: genera casos sobre fuente de datos, formato recibido, estado del receptor.
→ Para un issue de VALIDATION: genera campo concreto + valor + mensaje de error exacto.
→ Clave: el modelo usa exactamente los nombres de pantallas, campos y procesos que aparecen en la descripción del issue.

---

### ✅ Prompt 2 — Prohibición explícita de frases genéricas
```
PROHIBIDO: "el sistema responde correctamente", "acción correspondiente",
"estado esperado", "criterios del issue", "conforme a lo definido"
```
→ Fuerza al modelo a reemplazar cualquier frase vacía con información concreta del dominio.
→ Eliminó el problema de casos con < 150 caracteres que repetían el mismo texto.

---

### ✅ Prompt 3 — Casos complementarios con lista de existentes
```
[user]
Casos ya existentes (NO repetir estos escenarios, generar complementarios):
1. Validación de monto mínimo
2. Rechazo por permisos insuficientes
```
→ En modo AGREGAR, se envían los títulos de los casos existentes para que el modelo no repita escenarios.
→ Permite crecer la cobertura iterativamente sin duplicar casos.

---

### ✅ Prompt 4 — Campo explanation para dev/QA
```
[system]
EXPLANATION: párrafo de 2-3 oraciones — qué riesgo cubre, qué criterio valida,
qué debe verificar el QA o desarrollador al ejecutarlo.
```
→ Soluciona el problema de casos que el equipo no sabía cómo ejecutar.
→ Se guarda en Linear como sección separada bajo `---` en la descripción del sub-issue.

---

### ✅ Prompt 5 — Descripción limpia antes de enviar al modelo
```javascript
// En server.js antes de construir el userPrompt
const cleanDesc = description
  .replace(/^#{1,6}\s+/gm, '')
  .replace(/\*\*(.*?)\*\*/g, '$1')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  .trim();
```
→ Linear guarda las descripciones con markdown crudo. Enviarlas sin limpiar confundía al modelo.
→ Después de limpiar, el modelo recibe texto legible y genera casos más coherentes con el dominio.

---

### ✅ Prompt 6 — Modo Agregar vs Reemplazar
```javascript
// En Step2Generating (modal.jsx):
existingCases: mode === 'add'
  ? existingTests.map(t => ({ title: t.title.replace(/^\[TEST\]\s*/i, '') }))
  : []
// En modo replace: lista vacía → el modelo genera libremente sin restricción de duplicados
// En modo add: lista de existentes → el modelo los evita y genera complementarios
```
→ Permite al QA evolucionar la suite de pruebas en iteraciones sin perder lo que ya tenía.

---

### ✅ Prompt 7 — Parsear PDD desde descripción de Linear
```javascript
// En app.jsx — extrae URL del PDD de la descripción del proyecto en Linear
const pddMatch = meta.description.match(/\[PDD\]\(<?(https?:\/\/[^\s>)]+)>?\)/i);
```
→ No requiere un modelo de IA — regex simple sobre markdown de Linear.
→ Si el proyecto tiene PDD linkeado en Linear, aparece automáticamente en el modal como contexto.

---

## Prompts que fallaron (v1)

### ❌ Intento 1 — Sin contexto del issue
```
"Genera 3 casos de prueba para: Daily Return Table Processing"
```
→ Devolvió casos genéricos sobre SQL y tablas. Sin nada del dominio de Glendale.
→ Fix: añadir descripción completa del issue + contexto del proyecto.

---

### ❌ Intento 2 — Sin especificar formato de salida
```
[user]: Genera casos de prueba para este issue: <título>
```
→ Devolvió texto en markdown con bullet points. No parseable como JSON.
→ Fix: `"Devuelve exactamente N casos en JSON: [{title, given, when, then, explanation}]. Sin texto adicional."` al final del system prompt.

---

### ❌ Intento 3 — Prompt genérico para todos los tipos de issue
```
CUANDO: acción concreta con datos reales.
Incluye: valor numérico o texto específico, ruta o pantalla
```
→ Para issues de diseño o revisión, el modelo inventaba comparativas numéricas que no tenían sentido.
→ Ejemplo real: un issue de revisión de pantalla de SOMAR generó casos con "cantidad $0" y "monto negativo".
→ Fix: agregar detección de dominio (PASO 1) y reglas específicas por tipo (PASO 2). El dominio DISEÑO/UX tiene regla explícita: NUNCA generar valores numéricos de negocio.

---

### ❌ Intento 4 — Casos repetidos sin lista de existentes
→ Sin enviar los títulos de casos ya creados, el modelo generaba el mismo escenario que ya existía.
→ Fix: en modo AGREGAR, se envía la lista de títulos existentes en el userPrompt con la instrucción "NO repetir estos escenarios, generar complementarios".

---

### ❌ Intento 5 — Conteo incorrecto de issues (44 vs 49)
```graphql
issues(filter: {
  project: { id: { eq: $pid } }
  parent: { null: true }   ← Este filtro
})
```
→ Devolvió 44 issues en vez de 49. Linear asigna sub-issues directamente al proyecto.
→ Fix: eliminar el filtro `parent: {null: true}`. Sin filtros → 49 = lo que muestra Linear.

---

### ❌ Intento 6 — Descripción en markdown en Linear
→ Se guardaba `**DADO QUE**` como texto literal. Linear lo renderizaba con asteriscos visibles.
→ Fix: `stripMarkdown()` para limpiar descripciones al mostrar en UI. Los campos `given/when/then` se guardan separados en la descripción, no como un bloque de texto crudo.

---

## Helpers técnicos clave (v1)

| Función | Archivo | Qué resuelve |
|---|---|---|
| `stripMarkdown(text)` | screens.jsx | Limpia markdown crudo de Linear antes de mostrar descripciones |
| `computeCounts(issues)` | app.jsx | Calcula issues total / con tests / cobertura % para tarjetas |
| `mapLinearToRow(li)` | screens.jsx | Adapta issue de Linear al formato de fila de tabla |
| `mapLinearToDetail(li)` | screens.jsx | Adapta issue de Linear al formato de vista detalle + sub-issues |
| `buildCases(count)` | modal.jsx | Fallback local cuando /api/generate falla o no hay ANTHROPIC_API_KEY |
| `extractPDD(description)` | app.jsx (inline) | Parsea URL del PDD desde descripción markdown de Linear |
| `isTestIssue(issue)` | screens.jsx | Detecta si un sub-issue es de tipo test (label WORKSHOP-TEST o prefijo [TEST]) |
| `isTestChild(c)` | modal.jsx | Igual que isTestIssue, usado dentro del modal para listar casos existentes |
| `useRelativeTime(date)` | screens.jsx | Hook que actualiza "hace Xs / hace Xmin" cada segundo |
| `cleanDesc` (inline) | server.js | Limpia markdown de la descripción antes de enviársela a Claude |

---

## Métricas reales de la sesión (v1)

| Métrica | Valor |
|---|---|
| Proyectos conectados a Linear | 3 (Glendale, SOMAR-Elsa, Overall) |
| Issues reales fetched (Glendale) | 49 |
| Queries GraphQL implementadas | 4 (`fetchProjectIssues`, `fetchProject`, `fetchIssue`, `createTestCase`) |
| Mutaciones implementadas | 2 (`issueCreate` con label WORKSHOP-TEST, `issueArchive` para modo replace) |
| Endpoints en server.js | 2 (`/api/linear`, `/api/generate`) |
| Archivos creados/modificados | 7 (server.js, linear.js, app.jsx, screens.jsx, modal.jsx, icons.jsx, .env) |
| Bugs de runtime resueltos | 3 (BadgePill crash, conteo 49/44, estado simplificado) |
| Dominios detectados por el modelo | 9 (INCOMING, VALIDATION, EXECUTION, PRESENTATION, FRONTEND, BACKEND, DISEÑO/UX, QA/TESTING, BUG) |

### Costo estimado por generación (Claude Haiku 4.5)
| Casos | Tokens estimados | Costo aprox. |
|---|---|---|
| 3 casos | ~1.200 in / ~500 out | ~$0.001 |
| 6 casos | ~1.200 in / ~900 out | ~$0.002 |

> El prompt de sistema ahora es más largo (detección de dominio), pero Haiku 4.5 lo procesa en < 3 segundos y el costo sigue siendo marginal.

---

## Configuración requerida para generación real

1. Agrega tu API key en `ws/.env`:
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
2. Reinicia el servidor: `node server.js`
3. Sin la key, el modal usa `buildCases()` como fallback — el flujo completo funciona pero los casos son genéricos de placeholder.

---

## Si pudiéramos repetir (v1)

1. **Detección de dominio desde el Sprint 1** — el prompt genérico funcionó para issues funcionales pero generó ruido en issues de diseño y proceso desde el primer día.
2. **Cachear el PDD parseado** — el PDD de un proyecto es el mismo para todos sus issues. Parsearlo una vez y guardarlo en `localStorage` evita llamadas repetidas al servidor.
3. **Fixture de issues mock desde el inicio** — las primeras 30 minutos se fueron en entender por qué el conteo era 44 vs 49. Un fixture local con la forma exacta del response de Linear habría acelerado el desarrollo UI.
4. **`parent: {null: true}` es un antipatrón para proyectos Linear** — Linear asigna sub-issues al proyecto directamente, por lo que filtrar por padre nulo siempre da un subconjunto incorrecto del total.
5. **Campo `explanation` desde el inicio** — el equipo no sabía cómo ejecutar los casos sin contexto adicional. Haberlo pedido al modelo desde la primera versión habría evitado confusión en el equipo de QA.

---

---

# V2 — Segunda entrega

---

## Nuevas funcionalidades implementadas

### 1. Bug Reporter — Modal de creación de bugs con matching híbrido

Se añadió `BugReporterModal` (dentro de `screens.jsx`) con un flujo de 3 pasos:

```
PASO 1 — Dominio + descripción + sugerencias en vivo
  • El usuario selecciona el dominio del bug (etiqueta de Linear): Bug, ExecutionDomain,
    IncomingDomain, PresentationDomain, ValidationDomain, platform-backend, platform-frontend
  • Escribe la descripción del bug en lenguaje natural (español, inglés o mezcla)
  • Mientras escribe, `inferIssueTarget()` corre en el browser (TF-IDF + bigramas/trigramas)
    y actualiza `liveSuggestions` en tiempo real (debounce 350ms)
  • Las sugerencias aparecen como filas clicables — si el usuario selecciona una (previewPick),
    el CTA cambia a "Crear bug en SAAS-XXXX →" y salta directo al paso 3
  • Si hay dominio seleccionado sin match de texto, el pool se filtra por issues que tengan
    esa etiqueta de Linear
         │
         ▼
PASO 2 — Matching semántico (opcional, se salta si hay previewPick)
  • Corre un matching híbrido: primero `inferIssueTarget()` local, luego POST /api/match
    (Claude Haiku via Anthropic o OpenRouter) — los resultados se fusionan y deduplicán
  • Body enviado: { bugText, issues: [{id, title}], domain }
  • El usuario confirma el issue destino con un radio button
  • Badge verde "N tests" aparece si el issue ya tiene tests
  • Si hay tests previos: aviso "SAAS-XXXX ya tiene N caso(s) de prueba. Se crearán tests
    adicionales específicos para este bug."
  • Si no hay match semántico pero hay dominio: se muestran issues con esa etiqueta como
    "SUGERENCIAS" (fondo ámbar) para selección manual
         │
         ▼
PASO 3 — Progreso y creación (4 fases animadas)
  • Fase 1 — Generando casos de prueba con IA:
    POST /api/generate con { issueId, issueTitle, description, focus: 'error', count: 3 }
    Genera 3 casos de error_handling automáticamente para el bug reportado
  • Fase 2 — Creando sub-issue del bug en Linear:
    LinearAPI.createChildIssue({ parentId, title, description })
    Título auto-generado: "[DomainLabel] Bug: <primeros 60 chars de descripción>"
    Sin label WORKSHOP-TEST — es un issue de bug, no un test
  • Fase 3 — Creando casos de prueba como sub-issues:
    Por cada caso generado, LinearAPI.createTestCase({ parentId, title, description })
    con label WORKSHOP-TEST y formato GWT completo
  • Fase 4 — Completado:
    Toast de éxito en IssuesList: "✅ Bug creado en SAAS-XXXX con N caso(s) de prueba"
    y onRefresh() para actualizar la tabla desde Linear
```

**Estado clave añadido a `BugReporterModal`:**
```javascript
const [previewPick, setPreviewPick] = useState(null);
// Si el usuario selecciona un issue desde el paso 1, se guarda aquí.
// handleCreate(issueOverride) acepta previewPick directamente y salta al paso 3.
```

**Patrón de selección en paso 1 (filas clicables):**
```jsx
{liveSuggestions.map(issue => {
  const isPicked = previewPick && previewPick.id === issue.id;
  return (
    <div key={issue.id} onClick={() => setPreviewPick(isPicked ? null : issue)}
      style={{ borderLeft: '3px solid ' + (isPicked ? 'var(--cyan)' : 'var(--border-strong)') }}>
      <span>{isPicked ? '◉' : '○'}</span>
      <span>{issue.id}</span>
      <span>{issue.title}</span>
    </div>
  );
})}
```

---

### 2. Modal sin scroll — layout compacto en paso 1

**Problema:** El paso 1 del Bug Reporter tenía scroll interno porque el contenido superaba la altura visible.

**Fix aplicado:**
- Padding reducido: `16px 24px 20px` (antes `24px`)
- Textarea fija: `height: 78px, resize: 'none'` (antes crecía libremente)
- Gap entre secciones: `14px` (antes `20px`)
- Todos los elementos del paso 1 caben sin scroll en pantallas estándar (≥ 800px alto)

---

### 3. Coverage Map — vista de cobertura visual por issue

Se añadió el componente `CoverageMap` en `screens.jsx` y un toggle de vista en `IssuesList`.

**Componente:**
```jsx
function CoverageMap({ issues }) {
  const [filter, setFilter] = useState('all'); // 'all' | 'covered' | 'uncovered'
  const nonTest = issues.filter(i => !i.isTest);
  const covered   = nonTest.filter(i => (i.tests || 0) > 0);
  const uncovered = nonTest.filter(i => !(i.tests > 0));
  const pct = nonTest.length > 0 ? Math.round((covered.length / nonTest.length) * 100) : 0;
  // → 3 stat cards: "CON COBERTURA" (verde) / "DEUDA DE QA" (rojo) / "COBERTURA TOTAL" (cyan)
  // → 3 filtro tabs: Todos / Con Tests / Sin Tests
  // → Grid de tarjetas: verde (border izq. verde + badge "✓ N tests") / rojo (badge "SIN TESTS")
}
```

**Toggle de vista en `IssuesList`:**
```jsx
const [coverageView, setCoverageView] = useState(false);
// ...
{coverageView ? <CoverageMap issues={visibleIssues} /> : <>...tabla normal...</>}
```

El mapa reutiliza `visibleIssues` — respeta los filtros de estado y prioridad activos.

---

### 4. PDD como contexto para generación de casos

**Problema:** El URL del PDD (parseado desde la descripción del proyecto en Linear) se mostraba en `Step1Config` pero no se enviaba a la API de generación.

**Fix:** Se pasó `projectDoc` como prop desde `AIModalFlow` → `Step2Generating` y se incluyó en el payload:

```javascript
// En Step2Generating (modal.jsx):
const pddSnippet = projectDoc && projectDoc.url
  ? `\nDocumentación del proyecto (PDD): ${projectDoc.name} — ${projectDoc.url}`
  : (projectDoc && projectDoc.name ? `\nDocumentación del proyecto: ${projectDoc.name}` : '');

const payload = {
  issueId, issueTitle, description, focus, count,
  extraContext: [extra, pddSnippet].filter(Boolean).join('\n').trim(),
  existingCases,
};
```

→ El modelo ahora recibe la referencia al PDD en el `userPrompt`, lo que le permite orientar los casos hacia los criterios documentados en el diseño.

---

### 5. Badge de tests existentes en Bug Reporter paso 2

Los issues mostrados en el paso 2 del Bug Reporter incluyen un badge con el conteo de tests:

```jsx
{(issue.tests || 0) > 0 && (
  <span style={{ fontSize: 10, color: '#4ADE80' }}>
    {issue.tests} tests
  </span>
)}
```

Y antes del CTA, si el issue ya tiene tests, aparece un aviso:
```jsx
{selectedIssue && (selectedIssue.tests || 0) > 0 && (
  <div style={{ color: '#4ADE80' }}>
    <I.CheckCircle s={14} filled />
    <span>
      <strong>{selectedIssue.id}</strong> ya tiene{' '}
      <strong>{selectedIssue.tests} caso(s) de prueba</strong>.
      Se crearán tests adicionales específicos para este bug.
    </span>
  </div>
)}
```

---

### 6. Nuevo endpoint `/api/match` en server.js — matching semántico con Claude

Endpoint de matching semántico que usa **Claude Haiku** (no TF-IDF) para correlacionar la descripción del bug con los issues del proyecto:

```javascript
// POST /api/match
// Body: { bugText: string, domain?: string, issues: Array<{id, title}> }
// Response: { issueIds: string[] }
```

**Comportamiento real:**
- Soporta texto en español, inglés o mezcla de ambos — el model prompt lo indica explícitamente
- Si se incluye `domain`, el prompt instruye al modelo a preferir issues relacionados con ese dominio
- Devuelve entre 0 y 3 IDs de issues ordenados por relevancia semántica
- Si no hay proveedor configurado (`ANTHROPIC_API_KEY` o `OPENROUTER_API_KEY`), devuelve `{ issueIds: [] }` sin llamar a ninguna API
- `max_tokens: 128` — respuesta mínima (solo el JSON con IDs)

**System prompt del endpoint:**
```
You are a bug triage assistant. A user describes a bug in any language (Spanish, English, or mixed).
Return the IDs of the 1 to 3 most relevant issues from the list, ordered by relevance.
Consider semantic meaning across languages.
[Si domain está presente]: The user indicated the domain is "X" — prefer issues semantically related.
Return ONLY valid JSON: {"issueIds":["ID1","ID2"]} or {"issueIds":[]} if no issue is clearly relevant.
```

**Fix de proceso:** El servidor tenía una instancia vieja (PID 16836) corriendo sin el endpoint `/api/match`. Se terminó el proceso y se reinició con `node server.js`.

---

### 7. Soporte para OpenRouter como proveedor alternativo

Ambos endpoints `/api/generate` y `/api/match` soportan **OpenRouter** como alternativa a la API de Anthropic:

```javascript
// En server.js — lógica de selección de proveedor:
const anthropicKey  = process.env.ANTHROPIC_API_KEY;
const openrouterKey = process.env.OPENROUTER_API_KEY;
const provider = openrouterKey ? 'openrouter' : (anthropicKey ? 'anthropic' : null);
```

**Variables de entorno nuevas en `.env`:**
```
OPENROUTER_API_KEY=sk-or-...        ← si se usa OpenRouter en lugar de Anthropic directo
OPENROUTER_MODEL=anthropic/claude-haiku-4-5-20251001  ← opcional, este es el default
```

→ Si hay `OPENROUTER_API_KEY`, tiene prioridad sobre `ANTHROPIC_API_KEY`.
→ El modelo por defecto de OpenRouter es `anthropic/claude-haiku-4-5-20251001`.
→ Headers específicos de OpenRouter: `HTTP-Referer: http://localhost:3000` y `X-Title: QA Copilot - Beecker`.

---

### 8. Campos `depends_on`, `focus_note` y `type` en casos generados

El sistema prompt de `/api/generate` fue extendido para que el modelo retorne 3 campos adicionales por caso:

```json
{
  "title": "...",
  "given": "...",
  "when": "...",
  "then": "...",
  "explanation": "...",
  "type": "happy_path | edge_case | error_handling",
  "depends_on": "título exacto del caso existente o null",
  "focus_note": "razón si el tipo difiere del enfoque pedido, o null"
}
```

**`type`** — El enfoque que el QA eligió en Step1Config se pasa al modelo como regla:
- Todos los casos deben tener el `type` solicitado.
- EXCEPCIÓN: si el issue genuinamente no tiene suficientes escenarios de ese tipo, el modelo puede usar otro tipo — pero solo si incluye `focus_note` explicando por qué.

**`depends_on`** — Si un caso depende conceptualmente de otro (ej: "este caso solo tiene sentido si el caso X pasa"), el modelo indica el título del caso existente. Se muestra en la `ReviewCard` con badge púrpura.

**`focus_note`** — Solo presente cuando el `type` real difiere del solicitado. Se valida en `server.js`: si el modelo cambió el tipo sin justificación (`focus_note` vacío o `null`), se fuerza el tipo solicitado.

**`TypeBadge` en `ReviewCard`:**
```jsx
function TypeBadge({ type }) {
  const map = {
    happy_path:     { label: 'HAPPY PATH',    color: '#4ADE80' },
    edge_case:      { label: 'EDGE CASE',     color: '#FBBF24' },
    error_handling: { label: 'ERROR HANDLING',color: '#F87171' },
  };
  ...
}
```

---

### 9. Contexto GWT completo de casos existentes en modo Agregar

En v1, el modo AGREGAR enviaba solo los títulos de los casos existentes. En v2, se envía el DADO QUE / CUANDO / ENTONCES completo de cada caso existente, extraído desde la descripción del sub-issue en Linear:

```javascript
// En modal.jsx — extractGWTFromDesc():
function extractGWTFromDesc(desc) {
  const field = (kw) => {
    const m = desc.match(new RegExp('\\*\\*' + kw + '\\*\\*[:\\s]+([\\s\\S]*?)(?=\\n\\n\\*\\*|\\n\\*\\*|---|$)', 'i'));
    return m ? m[1].replace(/\*\*/g, '').replace(/\n+/g, ' ').trim() : '';
  };
  return { given: field('DADO QUE') || field('Given'), when: field('CUANDO') || field('When'), then: field('ENTONCES') || field('Then') };
}

// En Step2Generating — payload al modelo:
existingCases: mode === 'add'
  ? existingTests.map(t => {
      const gwt = extractGWTFromDesc(t.description);
      return { title: t.title.replace(/^\[TEST\]\s*/i, ''), given: gwt.given, when: gwt.when, then: gwt.then };
    })
  : [],
```

→ El system prompt ahora dice: "LEE EL DADO QUE/CUANDO/ENTONCES completo antes de generar. NO repitas ningún escenario ya cubierto, ni siquiera con distinto título."
→ Redujo significativamente la tasa de duplicación en modo AGREGAR.

---

### 10. Proyecto Good Funding añadido

Se añadió el cuarto proyecto real a `linear.js` y `app.jsx`:

```javascript
// linear.js
GOOD_FUNDING_PROJECT_ID: 'cbd9d64c-8b1e-4ebb-be72-a8b71dc50b18',

// app.jsx
good_funding: window.LINEAR_CONSTANTS ? window.LINEAR_CONSTANTS.GOOD_FUNDING_PROJECT_ID : null,
```

```javascript
// data.jsx
{
  id: 'good_funding',
  name: 'Good Funding',
  subtitle: 'Reconciliation Use Case',
  icon: 'dollar',
  iconColor: '#22C55E',
  iconBg: 'rgba(34, 197, 94, 0.12)',
  status: 'IN PROGRESS',
  statusVariant: 'cyan',
  agent: 'Jonathan',
  agentEmoji: '💰',
}
```

---

### 11. Corrección: animación `pulse` faltante

El paso 3 del Bug Reporter usaba `animation: 'pulse 1.2s ease-in-out infinite'` pero solo estaban definidos `@keyframes pulse-dot` y `@keyframes pulse-bar`.

**Fix en `QA Copilot Prototype.html`:**
```css
@keyframes pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50%       { opacity: 0.5; transform: scale(0.92); }
}
```

---

## Arquitectura actualizada (v2)

### Flujo de datos completo (v2)
```
Browser
  ├─ fetch POST /api/linear   ←─ window.LinearAPI (linear.js)
  │         │
  │         ▼
  │   server.js → Linear GraphQL API → api.linear.app/graphql
  │
  ├─ fetch POST /api/generate  ←─ Step2Generating (modal.jsx)
  │         │                     incluye pddSnippet en extraContext
  │         │                  ←─ BugReporterModal paso 3 (screens.jsx)
  │         │                     genera 3 casos error_handling para el bug
  │         ▼
  │   server.js → Anthropic API (claude-haiku-4-5-20251001)
  │               o OpenRouter API (si OPENROUTER_API_KEY está configurado)
  │
  ├─ inferIssueTarget(text, issues)   ←─ screens.jsx (cliente, sin red)
  │         TF-IDF + bigramas/trigramas — sugerencias en vivo en paso 1
  │
  └─ fetch POST /api/match     ←─ BugReporterModal paso 2 (screens.jsx)
            │                     combina resultado de inferIssueTarget + respuesta del modelo
            ▼
      server.js → Claude Haiku (Anthropic o OpenRouter)
            max_tokens: 128 · body: { bugText, domain, issues }
            Response: { issueIds: string[] }
```

### Proyectos Linear conectados (v2)
| Tarjeta UI | Nombre en Linear | Project ID |
|---|---|---|
| Glendale Parade Store | Glendale Returns Automation | `57158f12-3595-430b-a733-4f8ee7dce8a6` |
| Somar | SOMAR - Elsa | `54683855-72ef-4675-a241-fc5188b3eb74` |
| Overall | Overall | `4c92251c-5ceb-46ae-89fa-0d885658b92e` |
| Good Funding | Good Funding – Reconciliation use case | `cbd9d64c-8b1e-4ebb-be72-a8b71dc50b18` |

### Endpoints en server.js (v2)
| Endpoint | Método | Motor | Qué hace |
|---|---|---|---|
| `/api/linear` | POST | Linear GraphQL | Proxy a Linear GraphQL API |
| `/api/generate` | POST | Claude Haiku | Genera casos GWT con campos `type`, `depends_on`, `focus_note` |
| `/api/match` | POST | Claude Haiku | Matching semántico bilingüe descripción de bug → issues |

### Mutaciones GraphQL añadidas (v2)
| Mutación | Función | Descripción |
|---|---|---|
| `issueCreate` (sin label) | `createChildIssue` | Crea sub-issue de bug sin etiqueta WORKSHOP-TEST |

---

## Nuevos helpers técnicos (v2)

| Función | Archivo | Qué resuelve |
|---|---|---|
| `inferIssueTarget(text, issues)` | screens.jsx | TF-IDF + bigramas/trigramas en el browser para sugerencias en vivo (sin red) |
| `CoverageMap({ issues })` | screens.jsx | Componente de mapa visual de cobertura: stats + filtros + grid de tarjetas |
| `BugReporterCard(...)` | screens.jsx | Tarjeta de entrada al Bug Reporter en IssuesList |
| `handleCreate(issueOverride)` | screens.jsx | Acepta issue pre-seleccionado del paso 1 para saltarse el matching del paso 2 |
| `handleSearch()` | screens.jsx | Matching híbrido: TF-IDF local + Claude via `/api/match`, fusiona resultados |
| `extractGWTFromDesc(desc)` | modal.jsx | Parsea DADO QUE/CUANDO/ENTONCES de la descripción de un sub-issue existente |
| `pddSnippet` (inline) | modal.jsx | Construye el snippet del PDD para incluir en el payload de generación |
| `TypeBadge({ type })` | modal.jsx | Badge visual para el tipo de caso (HAPPY PATH / EDGE CASE / ERROR HANDLING) |
| `parseType(description)` | screens.jsx | Extrae el tipo de caso de la descripción de un sub-issue de Linear |
| `formatShortText(text, length)` | screens.jsx | Trunca texto a N caracteres con "…" para títulos autogenerados de bugs |

---

## Decisiones de diseño v2

### Por qué `previewPick` en vez de ir directo al paso 2
El flujo original siempre pasaba por el paso 2 (búsqueda semántica). Si el usuario ya sabe exactamente a qué issue pertenece el bug, obligarle a esperar la búsqueda y confirmar de nuevo es fricción innecesaria. `previewPick` permite un atajo: seleccionar desde el paso 1 y saltar al paso 3.

### Por qué el matching es híbrido (TF-IDF local + Claude en servidor)
- **TF-IDF en el browser** (`inferIssueTarget`): corre en < 10ms, no necesita red, alimenta las sugerencias en vivo mientras el usuario escribe. Sin costo de API.
- **Claude en servidor** (`/api/match`): semántica real — entiende sinónimos, mezcla de idiomas, y el `domain` como contexto adicional. Se dispara una sola vez al hacer click en "Buscar".
- Los resultados de ambos se fusionan y deduplicán: el keyword match se coloca primero, los IDs del modelo se añaden. Esto da el mejor de los dos mundos: velocidad + precisión.

### Por qué generar test cases automáticamente al reportar un bug
Cuando el QA reporta un bug, el contexto del problema está fresco. Generar 3 casos de error_handling en ese momento captura la intención sin que el QA tenga que abrir el issue y ejecutar el flujo de generación por separado. Los casos quedan como sub-issues del issue padre — visibles inmediatamente en la vista de detalle.

### Por qué `CoverageMap` reutiliza `visibleIssues`
- Mantiene coherencia: si el usuario tiene filtro activo, el mapa también filtra
- No requiere una nueva llamada a Linear — los datos ya están en memoria
- El toggle entre "Lista de Issues" y "Mapa de Cobertura" es instantáneo

### Por qué OpenRouter como alternativa a Anthropic directo
- Algunos contextos de demostración no tienen acceso directo a la API de Anthropic
- OpenRouter permite usar el mismo modelo (`anthropic/claude-haiku-4-5-20251001`) con una key diferente
- La lógica de selección de proveedor en `server.js` es un ternario de 1 línea — costo mínimo de mantenimiento

---

## Métricas acumuladas (v1 + v2)

| Métrica | v1 | v2 |
|---|---|---|
| Proyectos conectados a Linear | 3 | 4 |
| Endpoints en server.js | 2 | 3 |
| Archivos modificados en v2 | — | 5 (server.js, screens.jsx, modal.jsx, linear.js, QA Copilot Prototype.html) |
| Flujos de usuario completos | 1 (generación de tests) | 3 (generación · bug reporter · coverage map) |
| Bugs de runtime resueltos en v2 | — | 2 (`@keyframes pulse` faltante, servidor sin `/api/match`) |
| Queries GraphQL implementadas | 4 | 4 (sin cambios) |
| Mutaciones GraphQL implementadas | 2 | 3 (+ `createChildIssue` sin label) |
| Campos en respuesta del modelo | 5 | 8 (+ `type`, `depends_on`, `focus_note`) |
| Proveedores de IA soportados | 1 (Anthropic) | 2 (Anthropic + OpenRouter) |

---

## Si pudiéramos repetir (v2)

1. **`previewPick` desde el día 1 del Bug Reporter** — el paso 2 tiene valor cuando el match no es obvio, pero la mayoría de los bugs el QA ya sabe a qué issue van. El atajo del paso 1 debería ser el happy path.
2. **Pasar `projectDoc` a todos los pasos del modal desde el inicio** — se pasaba a `Step1Config` para mostrarlo visualmente pero nunca llegaba a `Step2Generating`. Es un error de prop-drilling que debería haberse detectado en la primera revisión del flujo de datos del modal.
3. **Verificar que la instancia del servidor tiene todos los endpoints antes de testear** — el servidor viejo (PID 16836) estaba corriendo sin `/api/match`. Agregar un health-check endpoint `/api/ping` con la lista de rutas activas habría detectado esto en segundos.
4. **Documentar desde el inicio que `/api/match` usa Claude y no TF-IDF** — la primera versión del diseño decía "TF-IDF simplificado en servidor", pero se cambió a Claude para mejor precisión semántica. El cambio no se reflejó en la documentación durante varias iteraciones.
5. **`extractGWTFromDesc` debería existir desde v1** — el modo AGREGAR enviaba solo títulos al modelo. Con el contenido GWT completo, el modelo evita duplicar escenarios ya cubiertos con mucha más precisión.
6. **`CoverageMap` con datos de estado de tests** — actualmente usa `i.tests` (conteo de sub-issues con label `WORKSHOP-TEST`). Para un mapa más preciso, distinguir también el estado: Passed / Failed / Pending, y filtrar por estado sería el siguiente paso natural.
