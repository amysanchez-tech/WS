require('dotenv').config();
const express = require('express');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'project')));

app.post('/api/linear', async (req, res) => {
  const apiKey = process.env.LINEAR_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      errors: [{ message: 'LINEAR_API_KEY no configurada en el archivo .env' }],
    });
  }
  try {
    const resp = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': apiKey,
      },
      body: JSON.stringify(req.body),
    });
    res.json(await resp.json());
  } catch (err) {
    res.status(500).json({ errors: [{ message: err.message }] });
  }
});

app.post('/api/generate', async (req, res) => {
  const anthropicKey  = process.env.ANTHROPIC_API_KEY;
  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const provider = openrouterKey ? 'openrouter' : (anthropicKey ? 'anthropic' : null);

  if (!provider) {
    return res.status(503).json({ error: 'Configura ANTHROPIC_API_KEY o OPENROUTER_API_KEY en el archivo .env' });
  }

  const { issueId, issueTitle, description, focus, count, extraContext, existingCases } = req.body;
  const n = Math.min(Math.max(parseInt(count) || 3, 1), 6);

  // Limpiar markdown de la descripción antes de enviarlo al modelo
  const cleanDesc = (description || '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const focusMap = {
    happy: 'flujo principal — el camino correcto y esperado según los criterios de aceptación del issue',
    edge:  'casos límite y variantes — estados vacíos, contenido largo, diferentes dispositivos o resoluciones, combinaciones inusuales de datos o configuración',
    error: 'escenarios negativos — datos inválidos, estados inconsistentes, permisos insuficientes, comportamiento ante fallas o ausencia de información',
  };
  const focusDescription = focusMap[focus] || focusMap.happy;

  const existingBlock = (existingCases || []).map((c, i) => {
    let block = `${i + 1}. ${c.title}`;
    if (c.given) block += `\n   DADO QUE: ${c.given}`;
    if (c.when)  block += `\n   CUANDO: ${c.when}`;
    if (c.then)  block += `\n   ENTONCES: ${c.then}`;
    return block;
  }).join('\n');

  const userPrompt = [
    `Issue: ${issueId || 'N/A'} — ${issueTitle || 'Sin título'}`,
    cleanDesc ? `\nDescripción del issue:\n${cleanDesc}` : '',
    extraContext ? `\nContexto adicional del proyecto:\n${extraContext}` : '',
    existingBlock ? `\nCasos ya existentes — LEE EL DADO QUE/CUANDO/ENTONCES completo antes de generar. NO repitas ningún escenario ya cubierto, ni siquiera con distinto título. Genera solo escenarios que amplíen la cobertura:\n${existingBlock}` : '',
    `\nEnfoque requerido: ${focusDescription}`,
    `Número de casos a generar: ${n}`,
  ].filter(Boolean).join('\n');

  const systemPrompt = `Eres un QA engineer senior especializado en BDD. Antes de generar, lees el issue completo e identificas su dominio real para que los casos sean relevantes y no genéricos.

─── PASO 1: DETECTAR DOMINIO ───────────────────────────────────────────────
Lee título y descripción. Identifica el dominio principal:

INCOMING       → ingesta de datos, recepción de archivos, importación, fuentes externas, feeds, carga inicial
VALIDATION     → reglas de validación, campos obligatorios, formatos, rangos permitidos, consistencia de datos
EXECUTION      → ejecución de procesos, automatizaciones, workflows, pasos de un flujo, triggers, jobs
PRESENTATION   → cómo se muestran los datos al usuario, formato de pantalla, tablas, reportes, exportación
FRONTEND       → componentes React/Vue/Angular, interacciones de usuario, estado del cliente, navegación, eventos
BACKEND        → endpoints REST/GraphQL, lógica de servidor, base de datos, servicios, integraciones externas
DISEÑO / UX    → mockups, Figma, layout, tipografía, colores, espaciado, responsive, guías visuales
QA / TESTING   → cobertura de pruebas, configuración de ambientes, scripts de prueba, datos de prueba, smoke tests
BUG            → falla existente, comportamiento incorrecto, crash, regresión

─── PASO 2: REGLAS POR DOMINIO ─────────────────────────────────────────────

INCOMING
  DADO QUE  → fuente de datos especificada (sistema origen, archivo, API, formato: CSV/JSON/XML), estado inicial del receptor
  CUANDO    → se recibe/importa el dato o archivo con características concretas del issue
  ENTONCES  → el dato queda disponible en el sistema en el formato y estado correcto; o se rechaza con el mensaje de error específico

VALIDATION
  DADO QUE  → campo o regla específica en el contexto del issue, valor de entrada concreto
  CUANDO    → se envía/guarda el dato con ese valor
  ENTONCES  → el sistema acepta el valor válido / rechaza el inválido con el mensaje de error correcto y no procesa el guardado

EXECUTION
  DADO QUE  → proceso o workflow nombrado en el issue, estado previo requerido (datos listos, permisos, dependencias)
  CUANDO    → se dispara la ejecución (botón, trigger, schedule, llamada)
  ENTONCES  → el proceso completa los pasos definidos en el issue; o falla con el comportamiento de error esperado

PRESENTATION
  DADO QUE  → pantalla o reporte específico del issue, datos existentes que se deben mostrar
  CUANDO    → el usuario navega o accede a esa pantalla/reporte
  ENTONCES  → los datos se muestran en el formato correcto (columnas, orden, formato de fecha/moneda, etiquetas visibles)

FRONTEND
  DADO QUE  → componente o página específica, estado inicial de la UI (cargado, vacío, con datos, con error)
  CUANDO    → el usuario interactúa con el elemento concreto (clic, input, scroll, navegación)
  ENTONCES  → el componente reacciona correctamente — estado visible, mensaje, redirección, elemento aparece/desaparece

BACKEND
  DADO QUE  → endpoint y método HTTP, estado de la BD o servicio, token/autenticación
  CUANDO    → se envía la petición con el payload específico del issue
  ENTONCES  → respuesta HTTP correcta, estructura del body, cambio en BD, comportamiento ante error

DISEÑO / UX
  DADO QUE  → pantalla o componente concreto del issue, dispositivo o resolución si aplica
  CUANDO    → el QA inspecciona/visualiza el elemento específico nombrado en el issue
  ENTONCES  → coincide con el diseño: tipografía, color (nombre o hex), espaciado, alineación, estado del componente visible
  NUNCA uses valores numéricos de negocio ni validaciones de formulario en issues de diseño

QA / TESTING
  DADO QUE  → ambiente de prueba configurado, datos de prueba disponibles, versión bajo prueba
  CUANDO    → el QA ejecuta el script o verificación descrita
  ENTONCES  → el resultado coincide con el criterio de aceptación definido; cobertura cumplida o ambiente listo

BUG
  DADO QUE  → condición exacta que reproduce la falla
  CUANDO    → se ejecuta la acción que la dispara
  ENTONCES  → el sistema se comporta correctamente (describe el comportamiento correcto, no el bug)

─── REGLAS GENERALES ───────────────────────────────────────────────────────
• TÍTULO: frase de acción específica al escenario (NO "Caso de prueba 1", NO "Verificación general")
• EXPLANATION: 2–3 oraciones — qué riesgo cubre, qué criterio del issue valida, qué debe verificar el QA al ejecutarlo
• Cada caso cubre un escenario DISTINTO. No repitas el mismo elemento o situación entre casos
• PROHIBIDO en cualquier campo: "el sistema responde correctamente", "acción correspondiente", "estado esperado", "criterios del issue", "conforme a lo definido", "de manera adecuada"
• Usa exactamente el lenguaje y los nombres del issue (pantallas, campos, procesos, endpoints mencionados)

REGLA DE TIPO (type):
El QA seleccionó el enfoque "${focus === 'happy' ? 'happy_path' : focus === 'edge' ? 'edge_case' : 'error_handling'}".
Genera TODOS los casos con ese type.
EXCEPCIÓN: si el issue genuinamente no tiene suficientes escenarios de ese tipo para llegar a ${n}, genera los que puedas con el type solicitado y los restantes con el tipo más apropiado para el issue — pero SOLO en esos casos adiciona el campo "focus_note" con una oración explicando por qué no fue posible generar más del tipo solicitado.

Devuelve exactamente ${n} casos. JSON puro sin texto adicional, sin bloques de código markdown:
[{ "title": "...", "given": "...", "when": "...", "then": "...", "explanation": "...", "type": "happy_path|edge_case|error_handling", "depends_on": "título del caso existente o null", "focus_note": "razón por la que se usó un tipo distinto al solicitado, o null" }]

• "type": happy_path = flujo correcto, edge_case = límite o variante, error_handling = falla o dato inválido.
• "depends_on": título exacto del caso existente del que depende, o null si es independiente.
• "focus_note": solo cuando el type difiere del enfoque solicitado — explica en una oración por qué no había más escenarios del tipo pedido. null en todos los demás.`;

  try {
    let raw = '';

    if (provider === 'openrouter') {
      const model = process.env.OPENROUTER_MODEL || 'anthropic/claude-haiku-4-5-20251001';
      const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${openrouterKey}`,
          'HTTP-Referer': 'http://localhost:3000',
          'X-Title': 'QA Copilot - Beecker',
        },
        body: JSON.stringify({
          model,
          max_tokens: 2048,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user',   content: userPrompt   },
          ],
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        return res.status(resp.status).json({ error: err.error?.message || 'Error en OpenRouter API' });
      }
      const data = await resp.json();
      raw = data.choices?.[0]?.message?.content || '';

    } else {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-haiku-4-5-20251001',
          max_tokens: 2048,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        return res.status(resp.status).json({ error: err.error?.message || 'Error en Anthropic API' });
      }
      const data = await resp.json();
      raw = data.content?.[0]?.text || '';
    }

    // Extraer el array JSON de la respuesta
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return res.status(500).json({ error: 'Respuesta no parseable', raw });

    const cases = JSON.parse(match[0]);
    const validTypes = ['happy_path', 'edge_case', 'error_handling'];
    const focusToType = { happy: 'happy_path', edge: 'edge_case', error: 'error_handling' };
    const requestedType = focusToType[focus] || 'happy_path';
    const normalized = cases.slice(0, n).map((c, i) => {
      const modelType  = validTypes.includes(c.type) ? c.type : requestedType;
      const hasFocusNote = c.focus_note && c.focus_note !== 'null' && String(c.focus_note).trim().length > 5;
      // Solo se acepta un tipo distinto al solicitado si el modelo lo justificó explícitamente
      const caseType   = (modelType !== requestedType && hasFocusNote) ? modelType : requestedType;
      const focusNote  = (caseType  !== requestedType && hasFocusNote) ? String(c.focus_note).trim() : null;
      return {
        id: 'TC-' + String(i + 1).padStart(3, '0'),
        title: c.title || `Caso ${i + 1}`,
        given: c.given || '',
        when: c.when || '',
        then: c.then || '',
        explanation: c.explanation || '',
        type: caseType,
        depends_on: (c.depends_on && c.depends_on !== 'null') ? c.depends_on : null,
        focus_note: focusNote,
      };
    });

    res.json({ cases: normalized });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/match', async (req, res) => {
  const anthropicKey  = process.env.ANTHROPIC_API_KEY;
  const openrouterKey = process.env.OPENROUTER_API_KEY;
  const provider = openrouterKey ? 'openrouter' : (anthropicKey ? 'anthropic' : null);

  if (!provider) return res.json({ issueIds: [] });

  const { bugText, issues, domain } = req.body;
  if (!bugText || !issues || !issues.length) return res.json({ issueIds: [] });

  const issueList = issues.map(iss => `- ${iss.id}: ${iss.title}`).join('\n');
  const systemPrompt = `You are a bug triage assistant. A user describes a bug in any language (Spanish, English, or mixed). Return the IDs of the 1 to 3 most relevant issues from the list, ordered by relevance. Consider semantic meaning across languages.${domain ? ` The user indicated the domain is "${domain}" — prefer issues that are semantically related to this domain.` : ''} Return ONLY valid JSON with no explanation: {"issueIds":["ID1","ID2"]} or {"issueIds":[]} if no issue is clearly relevant.`;
  const userPrompt = `Bug description:\n${bugText}${domain ? `\nDomain: ${domain}` : ''}\n\nIssues:\n${issueList}`;

  try {
    let raw = '';
    if (provider === 'openrouter') {
      const model = process.env.OPENROUTER_MODEL || 'anthropic/claude-haiku-4-5-20251001';
      const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${openrouterKey}`,
          'HTTP-Referer': 'http://localhost:3000',
          'X-Title': 'QA Copilot - Beecker',
        },
        body: JSON.stringify({
          model,
          max_tokens: 128,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user',   content: userPrompt   },
          ],
        }),
      });
      if (!resp.ok) return res.json({ issueIds: [] });
      const data = await resp.json();
      raw = data.choices?.[0]?.message?.content || '';
    } else {
      const resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-haiku-4-5-20251001',
          max_tokens: 128,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
      });
      if (!resp.ok) return res.json({ issueIds: [] });
      const data = await resp.json();
      raw = data.content?.[0]?.text || '';
    }
    const match = raw.match(/\{[\s\S]*?\}/);
    if (!match) return res.json({ issueIds: [] });
    const parsed = JSON.parse(match[0]);
    const validIds = (parsed.issueIds || []).filter(id => issues.find(iss => iss.id === id));
    res.json({ issueIds: validIds });
  } catch (_) {
    res.json({ issueIds: [] });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '127.0.0.1', () => {
  console.log(`\nQA Copilot corriendo en http://127.0.0.1:${PORT}`);
  console.log(`Abre: http://127.0.0.1:${PORT}/QA%20Copilot%20Prototype.html\n`);
});
