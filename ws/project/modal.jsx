// AI Generation Modal — 3 steps: Configuration, Generating, Review

const { useState: useStateM, useEffect: useEffectM } = React;

function detectIssueDomain(title, description) {
  const t = ((title || '') + ' ' + (description || '')).toLowerCase();
  if (/diseño|design|figma|mockup|wireframe|visual|layout|tipograf|color|espaciad|responsive|revisión de diseño|sesión|session|meeting|reunión|ux\b/.test(t)) return 'design';
  if (/validat|validac|campo requerid|field required|formulari|formato inv|rango|mínimo|máximo|regex/.test(t)) return 'validation';
  if (/incoming|ingesta|importa|carga inicial|feed|fuente externa|recepci[oó]n de dato/.test(t)) return 'incoming';
  if (/ejecuci[oó]n|execut|workflow|proceso automat|trigger|job\b|schedule|pipeline/.test(t)) return 'execution';
  if (/frontend|front.end|componente react|componente vue|evento de ui|navegaci[oó]n|interacci[oó]n/.test(t)) return 'frontend';
  if (/backend|back.end|\bapi\b|endpoint|graphql|rest|base de datos|database|servicio externo/.test(t)) return 'backend';
  if (/reporte|report|presentaci[oó]n|tabla de datos|exportar|columnas|display/.test(t)) return 'presentation';
  if (/\bbug\b|falla|crash|roto|regresión|incorrecto|no funciona/.test(t)) return 'bug';
  return 'generic';
}

function buildCases(count, issue) {
  const title = (issue && issue.title) || '';
  const id    = (issue && issue.identifier) || '';
  const desc  = (issue && issue.description) || '';
  const domain = detectIssueDomain(title, desc);
  const label  = id ? `${id} — ${title}` : title || 'este issue';

  const templatesByDomain = {
    design: [
      { title: 'Verificación de layout y jerarquía visual',
        given: `La pantalla descrita en "${label}" está cargada en el navegador con el diseño aprobado disponible como referencia`,
        when: 'El QA revisa el componente principal en la resolución de escritorio definida en el issue',
        then: 'El layout, jerarquía visual, alineación y espaciado coinciden con el mockup o especificación del issue',
        explanation: 'Valida que el diseño implementado respeta las guías visuales definidas. El QA debe comparar elemento por elemento contra el Figma o mockup referenciado.' },
      { title: 'Verificación de tipografía y colores',
        given: `El componente de "${label}" está renderizado en pantalla`,
        when: 'El QA inspecciona fuentes, tamaños de texto, colores y contraste de los elementos visibles',
        then: 'La tipografía, colores y contraste cumplen con las especificaciones del sistema de diseño definidas en el issue',
        explanation: 'Asegura consistencia visual con el design system. Revisar family, weight, size y color exactos de cada texto relevante.' },
      { title: 'Comportamiento responsive en móvil',
        given: `La pantalla de "${label}" se carga en viewport móvil (375px de ancho)`,
        when: 'El QA verifica los elementos de la UI en resolución móvil',
        then: 'Los elementos se adaptan sin overflow, superposición ni pérdida de contenido; los botones siguen siendo accesibles',
        explanation: 'Verifica que el diseño no se rompe en pantallas pequeñas. Prestar atención a textos truncados, imágenes y controles táctiles.' },
      { title: 'Estado vacío del componente',
        given: `La sección de "${label}" se muestra sin datos cargados`,
        when: 'El QA navega a la pantalla con un usuario que no tiene datos asociados',
        then: 'Se muestra el estado vacío diseñado para el componente según las especificaciones del issue',
        explanation: 'Los estados vacíos suelen no incluirse en el diseño inicial. Verificar que exista un mensaje o ilustración de empty state claro para el usuario.' },
      { title: 'Interactividad de estados hover/activo',
        given: `Los elementos interactivos de "${label}" están visibles en pantalla`,
        when: 'El QA pasa el cursor o hace clic sobre los botones y elementos interactivos principales',
        then: 'Los estados hover, focus y activo muestran el feedback visual correcto según el diseño (color, sombra, cursor)',
        explanation: 'Los estados de interacción son parte del diseño pero frecuentemente no se prueban en revisión estática. Verificar cada estado del botón o enlace principal.' },
      { title: 'Revisión de accesibilidad básica',
        given: `La pantalla de "${label}" está cargada con todos sus elementos`,
        when: 'El QA navega los elementos interactivos usando teclado (Tab) y verifica los atributos de accesibilidad',
        then: 'Los elementos tienen labels accesibles, el orden de tabulación es lógico y el contraste de texto cumple WCAG AA',
        explanation: 'Accesibilidad es parte de la calidad del diseño. Verificar que imágenes tengan alt text y que el foco de teclado sea visible.' },
    ],
    validation: [
      { title: `${label} — Campo obligatorio vacío`,
        given: 'El formulario del issue está abierto y el campo obligatorio se encuentra vacío',
        when: 'El usuario intenta enviar el formulario sin completar el campo requerido',
        then: 'El sistema muestra el mensaje de error de validación específico del campo y no procesa el envío',
        explanation: 'Verifica que las validaciones de campos obligatorios impiden el guardado de datos incompletos y comunican el error claramente al usuario.' },
      { title: `${label} — Valor fuera de rango permitido`,
        given: 'El formulario está listo para captura con el campo bajo prueba visible',
        when: 'El usuario ingresa un valor que excede el límite definido en las reglas del issue',
        then: 'El sistema rechaza el valor con el mensaje de error de rango correcto; el dato no se persiste',
        explanation: 'Valida que los límites definidos se aplican tanto en frontend como backend. El mensaje debe especificar el rango aceptado.' },
      { title: `${label} — Formato inválido`,
        given: 'El campo de captura del issue está visible y editable',
        when: 'El usuario ingresa un valor con formato incorrecto (ej: texto donde se espera número, fecha inválida)',
        then: 'El campo muestra el error de formato correspondiente y el cursor permanece en el campo para corrección',
        explanation: 'Confirma que la validación de formato funciona en tiempo real o al perder el foco, según el diseño definido en el issue.' },
    ],
    incoming: [
      { title: `${label} — Recepción exitosa de datos válidos`,
        given: `La fuente de datos de "${label}" envía un payload con estructura y valores correctos`,
        when: 'El sistema procesa el mensaje o archivo entrante',
        then: 'Los datos quedan disponibles en el sistema en el estado y formato esperado; no se generan errores en el log',
        explanation: 'Valida el flujo completo de ingesta cuando los datos vienen bien formados. Verificar que los campos se mapean correctamente al modelo interno.' },
      { title: `${label} — Recepción de datos con estructura inválida`,
        given: `La fuente de datos de "${label}" envía un payload con campos faltantes o mal formados`,
        when: 'El sistema intenta procesar el mensaje entrante',
        then: 'El sistema rechaza el registro, registra el error con detalle en el log y no corrompe datos existentes',
        explanation: 'Asegura que la ingesta es resiliente a datos malformados. El log de error debe incluir suficiente contexto para investigar el origen.' },
      { title: `${label} — Registro duplicado`,
        given: `El sistema ya tiene un registro previo del mismo origen que el dato entrante de "${label}"`,
        when: 'Llega un segundo mensaje con el mismo identificador',
        then: 'El sistema aplica la política de duplicados definida: actualiza, ignora o rechaza según la especificación del issue',
        explanation: 'Los duplicados son un caso frecuente en ingestas. Verificar que la lógica de deduplicación actúa correctamente según la regla de negocio.' },
    ],
    execution: [
      { title: `${label} — Ejecución exitosa del proceso`,
        given: `Todas las dependencias y datos requeridos por "${label}" están disponibles y en estado correcto`,
        when: 'Se dispara la ejecución del proceso (manual, trigger o schedule)',
        then: 'El proceso completa todos los pasos definidos en el issue sin errores; el estado final es el esperado',
        explanation: 'Valida el flujo nominal completo. Verificar que cada paso del workflow transita correctamente y el estado final queda persistido.' },
      { title: `${label} — Ejecución con dependencia faltante`,
        given: `Una dependencia requerida por "${label}" no está disponible al momento de ejecutar`,
        when: 'Se intenta disparar el proceso',
        then: 'El proceso se detiene de forma controlada, registra el motivo en el log y notifica según lo definido en el issue',
        explanation: 'Los procesos deben fallar de forma segura. Verificar que no se dejan estados intermedios inconsistentes cuando una dependencia no está lista.' },
      { title: `${label} — Idempotencia al re-ejecutar`,
        given: `El proceso de "${label}" ya fue ejecutado exitosamente una vez`,
        when: 'Se vuelve a disparar la misma ejecución con los mismos parámetros',
        then: 'El sistema maneja la re-ejecución según la política definida: omite, actualiza o produce error controlado sin duplicar efectos',
        explanation: 'La idempotencia es crítica en automatizaciones. Confirmar que ejecutar el mismo proceso dos veces no genera datos duplicados ni efectos secundarios inesperados.' },
    ],
    frontend: [
      { title: `${label} — Renderizado inicial del componente`,
        given: `El componente de "${label}" recibe los props o datos de API correctos`,
        when: 'El componente se monta por primera vez en la pantalla',
        then: 'El componente se renderiza sin errores de consola y muestra el estado inicial correcto',
        explanation: 'Verifica el estado de montaje del componente. Revisar la consola del navegador en busca de errores o warnings durante el render inicial.' },
      { title: `${label} — Interacción principal del usuario`,
        given: `El componente de "${label}" está en pantalla con sus controles habilitados`,
        when: 'El usuario realiza la acción principal definida en el issue (clic, input, selección)',
        then: 'El componente actualiza su estado correctamente y refleja el cambio en la UI sin recargar la página',
        explanation: 'Valida el manejo de eventos del componente. Verificar que el estado se actualiza y que no hay renders innecesarios o pérdida de datos.' },
      { title: `${label} — Estado de carga y error`,
        given: `El componente de "${label}" depende de datos de una API que tarda en responder`,
        when: 'Se dispara la petición y la API devuelve un error o tarda más de 3 segundos',
        then: 'El componente muestra el estado de loading y luego el estado de error con un mensaje comprensible para el usuario',
        explanation: 'Los estados intermedios (loading/error) son frecuentemente olvidados. Verificar que el usuario siempre sabe qué está pasando y puede recuperarse del error.' },
    ],
    backend: [
      { title: `${label} — Respuesta exitosa con datos válidos`,
        given: `El endpoint de "${label}" está disponible y el cliente envía un payload bien formado con autenticación válida`,
        when: 'Se realiza la petición HTTP con los parámetros correctos',
        then: 'El servidor responde con código 200/201, el body tiene la estructura definida en el issue y el dato queda persistido',
        explanation: 'Valida el contrato del endpoint. Verificar la estructura completa del response body y que los datos se guardan correctamente en la base de datos.' },
      { title: `${label} — Validación de payload inválido`,
        given: `El endpoint de "${label}" está disponible`,
        when: 'Se envía una petición con campos obligatorios faltantes o con tipos incorrectos',
        then: 'El servidor responde con 400 Bad Request y un body de error que especifica los campos inválidos',
        explanation: 'Verifica que el backend valida los datos de entrada y comunica claramente qué está mal. El mensaje de error debe ser útil para el cliente que integra.' },
      { title: `${label} — Acceso sin autenticación`,
        given: `El endpoint de "${label}" requiere autenticación según las reglas del issue`,
        when: 'Se realiza la petición sin token o con token expirado',
        then: 'El servidor responde con 401 Unauthorized y no expone datos del recurso',
        explanation: 'Confirma que los endpoints protegidos no son accesibles sin credenciales válidas. Importante para seguridad de la API.' },
    ],
    presentation: [
      { title: `${label} — Datos mostrados correctamente`,
        given: `La pantalla o reporte de "${label}" tiene datos disponibles para mostrar`,
        when: 'El usuario navega a la sección y espera a que cargue',
        then: 'Los datos se muestran en el formato correcto según el issue: columnas, orden, formato de fecha/moneda y etiquetas visibles',
        explanation: 'Valida que los datos llegan correctamente desde backend y se formatean bien en UI. Verificar especialmente formatos regionales (fechas, moneda, decimales).' },
      { title: `${label} — Paginación o scroll con muchos datos`,
        given: `La fuente de datos de "${label}" tiene más registros que los que caben en pantalla`,
        when: 'El usuario navega a la siguiente página o hace scroll para cargar más',
        then: 'Los datos adicionales se cargan correctamente sin duplicar ni perder los ya mostrados',
        explanation: 'La paginación es un caso de borde frecuente. Verificar que el estado del componente maneja correctamente la carga incremental.' },
      { title: `${label} — Estado sin resultados`,
        given: `La fuente de datos de "${label}" no retorna registros (filtro sin resultados o sin datos)`,
        when: 'El usuario accede a la pantalla o aplica un filtro que no retorna resultados',
        then: 'Se muestra el estado vacío con un mensaje comprensible; no aparecen errores ni filas en blanco',
        explanation: 'El estado vacío debe guiar al usuario. Verificar que el mensaje le dice qué hacer a continuación (cambiar filtro, crear registro, etc.).' },
    ],
    bug: [
      { title: `${label} — Reproducción de la falla reportada`,
        given: 'El sistema está en las condiciones exactas descritas en el issue donde ocurre la falla',
        when: 'Se ejecuta la secuencia de pasos que reproduce el bug según el issue',
        then: 'El sistema se comporta correctamente y no reproduce la falla; el flujo completa sin errores',
        explanation: 'Caso de regresión principal. Debe ejecutarse exactamente como se describe en el issue para confirmar que el fix es efectivo.' },
      { title: `${label} — Flujo normal no afectado por el fix`,
        given: 'El sistema tiene aplicado el fix del issue y está en condiciones normales de operación',
        when: 'Se ejecuta el flujo principal que usa la misma funcionalidad corregida con datos válidos',
        then: 'El flujo normal completa correctamente sin errores nuevos introducidos por el fix',
        explanation: 'Verifica que el fix no rompió el camino feliz. Es común que un parche resuelva el bug pero introduzca regresiones en casos adyacentes.' },
      { title: `${label} — Caso límite cercano al bug`,
        given: 'El sistema tiene aplicado el fix y se configura con datos cercanos al límite donde ocurría la falla',
        when: 'Se ejecuta la acción con valores en el límite del rango problemático',
        then: 'El sistema maneja el caso límite correctamente sin reproducir ni enmascarar la falla original',
        explanation: 'Los bugs frecuentemente tienen casos límite adyacentes no cubiertos. Verificar valores justo en el borde del escenario fallido original.' },
    ],
    generic: [
      { title: `${label} — Flujo principal exitoso`,
        given: `El sistema está listo y el usuario tiene los permisos necesarios para ejecutar "${label}"`,
        when: 'El usuario ejecuta la acción principal descrita en el issue con datos válidos',
        then: 'El sistema completa la operación correctamente y muestra el resultado esperado al usuario',
        explanation: 'Caso del camino feliz. Verificar que la funcionalidad principal del issue se puede ejecutar de punta a punta sin errores.' },
      { title: `${label} — Manejo de error controlado`,
        given: `El sistema está en operación normal para "${label}"`,
        when: 'Ocurre una condición de error definida en el issue (dato inválido, falta de permisos, recurso no disponible)',
        then: 'El sistema muestra un mensaje de error claro y no deja el sistema en un estado inconsistente',
        explanation: 'Valida que los errores se manejan graciosamente. El usuario debe entender qué salió mal y qué puede hacer.' },
      { title: `${label} — Validación de permisos`,
        given: `Un usuario sin los permisos suficientes intenta acceder a la funcionalidad de "${label}"`,
        when: 'El usuario intenta ejecutar la acción restringida',
        then: 'El sistema deniega el acceso con un mensaje apropiado y no expone información no autorizada',
        explanation: 'Verifica el control de acceso. Asegurar que la autorización se aplica tanto en frontend (UI oculta controles) como en backend (API rechaza la petición).' },
    ],
  };

  const pool = templatesByDomain[domain] || templatesByDomain.generic;
  return Array.from({ length: count }, (_, i) => ({
    id: 'TC-' + String(i + 1).padStart(3, '0'),
    ...(pool[i % pool.length]),
  }));
}

function extractGWTFromDesc(desc) {
  if (!desc) return {};
  const field = (kw) => {
    const m = desc.match(new RegExp('\\*\\*' + kw + '\\*\\*[:\\s]+([\\s\\S]*?)(?=\\n\\n\\*\\*|\\n\\*\\*|---|$)', 'i'));
    return m ? m[1].replace(/\*\*/g, '').replace(/\n+/g, ' ').trim() : '';
  };
  return {
    given: field('DADO QUE') || field('Given'),
    when:  field('CUANDO')   || field('When'),
    then:  field('ENTONCES') || field('Then'),
  };
}

function TypeBadge({ type }) {
  const map = {
    happy_path:     { label: 'HAPPY PATH',     bg: 'rgba(74,222,128,0.10)',  color: '#4ADE80', border: 'rgba(74,222,128,0.35)'  },
    edge_case:      { label: 'EDGE CASE',       bg: 'rgba(251,191,36,0.10)', color: '#FBBF24', border: 'rgba(251,191,36,0.35)' },
    error_handling: { label: 'ERROR HANDLING',  bg: 'rgba(248,113,113,0.10)',color: '#F87171', border: 'rgba(248,113,113,0.35)' },
  };
  const s = map[type] || map.happy_path;
  return (
    <span style={{
      padding: '2px 8px', borderRadius: 4,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      fontSize: 9, fontWeight: 700, letterSpacing: 1,
      fontFamily: 'JetBrains Mono, monospace', whiteSpace: 'nowrap', flexShrink: 0,
    }}>{s.label}</span>
  );
}

function isTestChild(c) {
  return (c.labels && c.labels.nodes && c.labels.nodes.some(l => l.name === 'WORKSHOP-TEST')) ||
    (c.title && c.title.startsWith('[TEST]'));
}

function AIModalFlow({ onClose, onComplete, linearIssue, projectDoc }) {
  const [step, setStep] = useStateM(1);
  const [count, setCount] = useStateM(3);
  const [focus, setFocus] = useStateM('happy');
  const [extra, setExtra] = useStateM('');
  const [mode, setMode] = useStateM('add');       // 'add' | 'replace'
  const [generatedCases, setGeneratedCases] = useStateM(null);
  const [isFallback, setIsFallback] = useStateM(false);

  const existingTests = (linearIssue && linearIssue.children && linearIssue.children.nodes
    ? linearIssue.children.nodes.filter(isTestChild)
    : []);

  function handleDone(cases, fallback) {
    setGeneratedCases(cases);
    setIsFallback(!!fallback);
    setStep(3);
  }

  function handleComplete(cases) {
    onComplete(cases, mode, existingTests.map(t => t.id));
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(8, 14, 26, 0.72)',
        backdropFilter: 'blur(4px)', zIndex: 100,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        animation: 'fade-in 180ms ease',
      }}
    >
      {step === 1 && <Step1Config
        count={count} setCount={setCount}
        focus={focus} setFocus={setFocus}
        extra={extra} setExtra={setExtra}
        linearIssue={linearIssue}
        projectDoc={projectDoc}
        mode={mode} setMode={setMode}
        existingTests={existingTests}
        onCancel={onClose}
        onGenerate={() => setStep(2)}
      />}
      {step === 2 && <Step2Generating
        count={count} focus={focus} extra={extra}
        linearIssue={linearIssue}
        projectDoc={projectDoc}
        existingTests={existingTests}
        mode={mode}
        onDone={handleDone}
        onCancel={onClose}
      />}
      {step === 3 && <Step3Review
        cases={generatedCases || buildCases(count, linearIssue)}
        isFallback={isFallback}
        mode={mode}
        existingCount={existingTests.length}
        onBack={() => setStep(1)}
        onComplete={handleComplete}
        onClose={onClose}
      />}
    </div>
  );
}

function ModalShell({ children, width = 520 }) {
  return (
    <div
      onClick={e => e.stopPropagation()}
      style={{
        width, maxWidth: '92vw',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-strong)',
        borderRadius: 14,
        boxShadow: '0 24px 64px rgba(0,0,0,0.5), 0 0 0 1px rgba(45,217,240,0.06)',
        overflow: 'hidden',
        animation: 'slide-up 220ms cubic-bezier(.2,.7,.3,1)',
      }}
    >{children}</div>
  );
}

function ModalHeader({ icon, title, eyebrow, onClose }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {icon}
        <div>
          {eyebrow && <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5 }}>{eyebrow}</div>}
          <div style={{ fontSize: 17, fontWeight: 600, color: 'var(--text-0)' }}>{title}</div>
        </div>
      </div>
      <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-2)', cursor: 'pointer', padding: 4, display: 'inline-flex' }}>
        <I.X s={18} />
      </button>
    </div>
  );
}

// ============== Step 1: Configuration ==============

function Step1Config({ count, setCount, focus, setFocus, extra, setExtra, linearIssue, projectDoc, mode, setMode, existingTests, onCancel, onGenerate }) {
  const issueLabel = linearIssue
    ? `Issue ${linearIssue.identifier} — ${linearIssue.title}`
    : 'Issue seleccionado';
  const descLabel = linearIssue && linearIssue.description
    ? 'Descripción del issue (cargada)'
    : 'Descripción del issue';
  const docLabel = projectDoc ? projectDoc.name : 'Documentación del proyecto';
  const contextLines = [
    { text: issueLabel, url: null },
    { text: descLabel, url: null },
    { text: docLabel + (projectDoc && projectDoc.url ? '' : ' (sin enlace)'), url: projectDoc && projectDoc.url },
  ];

  return (
    <ModalShell width={540}>
      <ModalHeader
        onClose={onCancel}
        title="Generar casos de prueba con IA"
        icon={<span style={{ color: 'var(--cyan)', display: 'inline-flex' }}><I.Sparkles s={20} /></span>}
      />
      <div style={{ padding: '22px 24px', maxHeight: '70vh', overflowY: 'auto' }}>

        {/* Contexto */}
        <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 10 }}>
          CONTEXTO QUE USARÁ EL AGENTE
        </div>
        <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 8, padding: 14, marginBottom: 20 }}>
          {contextLines.map((line, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '5px 0', fontSize: 13, color: 'var(--text-1)' }}>
              <span style={{ color: 'var(--green)', display: 'inline-flex', flexShrink: 0, marginTop: 1 }}>
                <I.CheckCircle s={16} filled />
              </span>
              {line.url
                ? <a href={line.url} target="_blank" rel="noreferrer" style={{ color: 'var(--cyan)', textDecoration: 'underline', textDecorationColor: 'rgba(45,217,240,0.4)' }}>{line.text} <I.External s={11} /></a>
                : <span>{line.text}</span>
              }
            </div>
          ))}
        </div>

        {/* Modo: Agregar / Reemplazar (solo si hay casos existentes) */}
        {existingTests.length > 0 && (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 10 }}>
              CASOS EXISTENTES — {existingTests.length} encontrados
            </div>
            <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 14px', marginBottom: 10 }}>
              {existingTests.slice(0, 3).map((t, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', fontSize: 12, color: 'var(--text-2)' }}>
                  <span style={{ color: 'var(--cyan)', display: 'inline-flex' }}><I.CheckCircle s={13} filled /></span>
                  {t.title.replace(/^\[TEST\]\s*/i, '')}
                </div>
              ))}
              {existingTests.length > 3 && (
                <div style={{ fontSize: 11, color: 'var(--text-3)', paddingTop: 4 }}>
                  + {existingTests.length - 3} más...
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <ModeChip active={mode === 'add'} onClick={() => setMode('add')}>
                + Agregar a los existentes
              </ModeChip>
              <ModeChip active={mode === 'replace'} danger onClick={() => setMode('replace')}>
                ↺ Reemplazar todos
              </ModeChip>
            </div>
            {mode === 'replace' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 12, color: 'var(--amber)' }}>
                <I.Warning s={13} />
                Se archivarán los {existingTests.length} casos existentes antes de crear los nuevos.
              </div>
            )}
          </div>
        )}

        <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 12 }}>
          CONFIGURACIÓN
        </div>

        <div style={{ marginBottom: 18 }}>
          <label style={{ fontSize: 13, color: 'var(--text-1)', display: 'block', marginBottom: 8 }}>Número de casos a generar</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Stepper count={count} setCount={setCount} min={1} max={6} />
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>
              {mode === 'add' && existingTests.length > 0
                ? `Total resultante: ${existingTests.length + count} casos`
                : 'El agente puede generar entre 1 y 6 casos.'}
            </span>
          </div>
        </div>

        <div style={{ marginBottom: 18 }}>
          <label style={{ fontSize: 13, color: 'var(--text-1)', display: 'block', marginBottom: 8 }}>Enfoque</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <FocusChip active={focus === 'happy'} onClick={() => setFocus('happy')}>Happy path {focus === 'happy' && '✓'}</FocusChip>
            <FocusChip active={focus === 'edge'} onClick={() => setFocus('edge')}>Edge cases {focus === 'edge' && '✓'}</FocusChip>
            <FocusChip active={focus === 'error'} onClick={() => setFocus('error')}>Error handling {focus === 'error' && '✓'}</FocusChip>
          </div>
        </div>

        <div>
          <label style={{ fontSize: 13, color: 'var(--text-1)', display: 'block', marginBottom: 8 }}>Agregar contexto adicional (opcional)</label>
          <textarea
            value={extra}
            onChange={e => setExtra(e.target.value)}
            placeholder="Ej: considera que el umbral de auto-aprobación es $150 USD..."
            rows={3}
            style={{
              width: '100%', padding: '10px 12px',
              background: 'var(--bg-input)', border: '1px solid var(--border)',
              borderRadius: 8, color: 'var(--text-0)', fontSize: 13,
              fontFamily: 'inherit', resize: 'vertical', outline: 'none',
            }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12, padding: '16px 24px', borderTop: '1px solid var(--border)' }}>
        <button onClick={onCancel} style={{
          background: 'transparent', border: 'none', color: 'var(--text-1)',
          fontSize: 14, padding: '8px 14px', cursor: 'pointer', fontFamily: 'inherit',
        }}>Cancelar</button>
        <GradientButton onClick={onGenerate}>
          <I.Sparkles s={14} /> Generar con IA <I.ArrowRight s={14} />
        </GradientButton>
      </div>
    </ModalShell>
  );
}

function ModeChip({ active, danger, onClick, children }) {
  return (
    <button onClick={onClick} style={{
      padding: '7px 14px', borderRadius: 8,
      background: active ? (danger ? 'rgba(245,158,11,0.12)' : 'var(--cyan-soft)') : 'var(--bg-input)',
      color: active ? (danger ? 'var(--amber)' : 'var(--cyan)') : 'var(--text-2)',
      border: `1px solid ${active ? (danger ? 'var(--amber-border)' : 'var(--cyan-border)') : 'var(--border)'}`,
      fontSize: 13, fontWeight: active ? 600 : 400,
      cursor: 'pointer', fontFamily: 'inherit', transition: 'all 140ms ease',
    }}>{children}</button>
  );
}

function Stepper({ count, setCount, min, max }) {
  const dec = () => setCount(Math.max(min, count - 1));
  const inc = () => setCount(Math.min(max, count + 1));
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
      <button onClick={dec} style={stepperBtn}><I.Minus /></button>
      <div style={{ width: 44, textAlign: 'center', fontSize: 14, fontWeight: 600, color: 'var(--text-0)' }}>{count}</div>
      <button onClick={inc} style={stepperBtn}><I.Plus /></button>
    </div>
  );
}

const stepperBtn = {
  width: 32, height: 32, background: 'transparent', border: 'none',
  color: 'var(--text-1)', cursor: 'pointer', display: 'inline-flex',
  alignItems: 'center', justifyContent: 'center',
};

function FocusChip({ active, onClick, children }) {
  return (
    <button onClick={onClick} style={{
      padding: '7px 16px', borderRadius: 999,
      background: active ? 'var(--cyan)' : 'var(--bg-input)',
      color: active ? '#0A1220' : 'var(--text-1)',
      border: `1px solid ${active ? 'var(--cyan)' : 'var(--border)'}`,
      fontSize: 13, fontWeight: active ? 600 : 500,
      cursor: 'pointer', fontFamily: 'inherit', transition: 'all 140ms ease',
    }}>{children}</button>
  );
}

// ============== Step 2: Generating (llamada real a Claude) ==============

function Step2Generating({ count, focus, extra, linearIssue, projectDoc, existingTests, mode, onDone, onCancel }) {
  const [progress, setProgress] = useStateM(0);
  const [phase, setPhase] = useStateM(0);
  const [statusText, setStatusText] = useStateM('Iniciando...');

  const issueRef = linearIssue ? linearIssue.identifier : 'issue';

  useEffectM(() => {
    // Barra de progreso animada (hasta 88%, el resto al terminar)
    const progressInterval = setInterval(() => {
      setProgress(p => (p < 88 ? p + 1.2 : p));
    }, 80);

    // Fases visuales
    setTimeout(() => { setPhase(1); setStatusText(`Leyendo ${issueRef} y descripción...`); }, 400);
    setTimeout(() => { setPhase(2); setStatusText('Razonando sobre escenarios BDD...'); }, 1400);
    setTimeout(() => { setPhase(3); setStatusText(`Generando ${count} casos en formato Dado/Cuando/Entonces...`); }, 2400);

    // Llamada real al endpoint /api/generate
    const pddSnippet = projectDoc && projectDoc.url
      ? `\nDocumentación del proyecto (PDD): ${projectDoc.name} — ${projectDoc.url}`
      : (projectDoc && projectDoc.name ? `\nDocumentación del proyecto: ${projectDoc.name}` : '');

    const payload = {
      issueId: linearIssue ? linearIssue.identifier : '',
      issueTitle: linearIssue ? linearIssue.title : '',
      description: linearIssue ? (linearIssue.description || '') : '',
      focus,
      count,
      extraContext: [extra, pddSnippet].filter(Boolean).join('\n').trim(),
      mode,
      existingCases: mode === 'add'
        ? existingTests.map(t => {
            const gwt = extractGWTFromDesc(t.description);
            return {
              title: t.title.replace(/^\[TEST\]\s*/i, ''),
              given: gwt.given || '',
              when:  gwt.when  || '',
              then:  gwt.then  || '',
            };
          })
        : [],
    };

    fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(r => r.json())
      .then(data => {
        clearInterval(progressInterval);
        setProgress(100);
        setPhase(4);
        const aiCases = data.cases && data.cases.length > 0 ? data.cases : null;
        setTimeout(() => onDone(aiCases || buildCases(count, linearIssue), !aiCases), 350);
      })
      .catch(() => {
        clearInterval(progressInterval);
        setProgress(100);
        setTimeout(() => onDone(buildCases(count, linearIssue), true), 350);
      });

    return () => clearInterval(progressInterval);
  }, []);

  const steps = [
    { label: `Leyendo ${issueRef} y criterios de aceptación...` },
    { label: 'Analizando descripción y PDD del proyecto...' },
    { label: 'Razonando sobre escenarios BDD...' },
    { label: `Generando ${count} casos en formato Dado/Cuando/Entonces...` },
  ];

  const currentCase = Math.min(count, Math.floor(progress / (100 / count)) + 1);

  return (
    <ModalShell width={560}>
      <ModalHeader
        onClose={onCancel}
        eyebrow="GENERANDO CON CLAUDE HAIKU"
        title="Architect Assistant"
        icon={<span style={{ color: 'var(--cyan)', display: 'inline-flex' }}><I.Sparkles s={22} /></span>}
      />
      <div style={{ padding: '22px 28px' }}>
        <div style={{ position: 'relative', paddingLeft: 22, marginBottom: 22 }}>
          <div style={{ position: 'absolute', left: 9, top: 12, bottom: 12, width: 1.5, background: 'var(--border)' }} />
          {steps.map((s, i) => (
            <PhaseRow key={i} state={phase > i ? 'done' : phase === i ? 'active' : 'pending'} label={s.label} />
          ))}
        </div>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 11, color: 'var(--cyan)', fontWeight: 700, letterSpacing: 1.5 }}>PROGRESS</span>
            <span style={{ fontSize: 12, color: 'var(--cyan)', fontWeight: 600 }}>{Math.round(progress)}%</span>
          </div>
          <div style={{ height: 6, background: 'var(--bg-input)', borderRadius: 4, overflow: 'hidden', marginBottom: 10 }}>
            <div style={{
              height: '100%', width: `${progress}%`,
              background: 'linear-gradient(90deg, #2DD9F0, #1FB8CC, #2DD9F0)',
              backgroundSize: '200% 100%',
              animation: 'pulse-bar 1.6s linear infinite',
              borderRadius: 4, transition: 'width 80ms linear',
            }} />
          </div>
          <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-2)' }}>
            {progress < 100 ? `Generando caso ${currentCase} de ${count}...` : statusText}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '16px 24px', borderTop: '1px solid var(--border)' }}>
        <button disabled style={{
          padding: '9px 22px', background: 'var(--bg-input)', border: '1px solid var(--border)',
          color: 'var(--text-3)', borderRadius: 8, fontSize: 12, fontWeight: 600,
          letterSpacing: 1.5, cursor: 'not-allowed', fontFamily: 'inherit',
        }}>CANCELAR</button>
      </div>
    </ModalShell>
  );
}

function PhaseRow({ state, label }) {
  const isActive = state === 'active';
  const isDone = state === 'done';
  const color = isDone ? 'var(--green)' : isActive ? 'var(--cyan)' : 'var(--text-3)';

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, padding: '10px 0', position: 'relative' }}>
      <div style={{
        position: 'absolute', left: -22, top: 12, width: 18, height: 18,
        borderRadius: 999, background: 'var(--bg-card)', border: `1.5px solid ${color}`,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        boxShadow: isActive ? '0 0 0 4px rgba(45,217,240,0.15)' : 'none',
      }}>
        {isDone && <span style={{ color: 'var(--green)', display: 'inline-flex' }}><I.Check s={11} /></span>}
        {isActive && <span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--cyan)', animation: 'pulse-dot 1.2s ease-in-out infinite' }} />}
      </div>
      <div style={{ flex: 1, paddingLeft: 4 }}>
        <div style={{
          fontSize: 13.5, color: isDone ? 'var(--text-1)' : isActive ? 'var(--cyan)' : 'var(--text-3)',
          lineHeight: 1.45, marginBottom: isActive ? 8 : 0, fontWeight: isActive ? 500 : 400,
        }}>{label}</div>
        {isActive && (
          <div style={{ width: 220, height: 3, background: 'var(--bg-input)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{
              height: '100%', width: '40%',
              background: 'linear-gradient(90deg, transparent, var(--cyan), transparent)',
              backgroundSize: '200% 100%', animation: 'shimmer 1.4s linear infinite',
            }} />
          </div>
        )}
      </div>
    </div>
  );
}

// ============== Step 3: Review ==============

function Step3Review({ cases, isFallback, mode, existingCount, onBack, onComplete, onClose }) {
  const [expanded, setExpanded] = useStateM(0);
  const [saving, setSaving] = useStateM(false);

  async function handleConfirm() {
    setSaving(true);
    try {
      if (onComplete) await onComplete(cases);
    } finally {
      setSaving(false);
    }
    onClose();
  }

  const actionLabel = mode === 'replace' && existingCount > 0
    ? `Archivar ${existingCount} existentes y crear ${cases.length} nuevos`
    : `Crear ${cases.length} casos en Linear`;

  return (
    <ModalShell width={560}>
      <div style={{ padding: '20px 24px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ padding: '3px 10px', background: 'var(--cyan-soft)', color: 'var(--cyan)', fontSize: 10, fontWeight: 700, letterSpacing: 1.5, borderRadius: 4 }}>PASO 3</span>
            <span style={{ fontSize: 13, color: 'var(--text-2)' }}>Revisión Final</span>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-2)', cursor: 'pointer', padding: 4, display: 'inline-flex' }}>
            <I.X s={18} />
          </button>
        </div>
        <h2 style={{ fontSize: 20, fontWeight: 700, margin: '8px 0 4px', letterSpacing: -0.3 }}>
          Revisar casos generados antes de guardar
        </h2>
        <div style={{ fontSize: 13, color: 'var(--text-2)', marginBottom: isFallback ? 12 : 18 }}>
          {cases.length} casos generados · Revisa antes de crear en Linear
        </div>

        {isFallback && (
          <div style={{
            display: 'flex', alignItems: 'flex-start', gap: 10,
            background: 'rgba(245,158,11,0.07)', border: '1px solid var(--amber-border)',
            borderRadius: 8, padding: '10px 14px', marginBottom: 16,
          }}>
            <span style={{ color: 'var(--amber)', display: 'inline-flex', flexShrink: 0, marginTop: 1 }}><I.Warning s={15} /></span>
            <div style={{ fontSize: 12.5, color: 'var(--text-1)', lineHeight: 1.5 }}>
              <span style={{ color: 'var(--amber)', fontWeight: 600 }}>Modo demo — Claude no respondió.</span>
              {' '}Estos casos son ejemplos basados en el contexto del issue. Para generación real añade{' '}
              <span className="mono" style={{ fontSize: 11, padding: '1px 6px', background: 'var(--bg-input)', borderRadius: 4 }}>ANTHROPIC_API_KEY</span>
              {' '}al archivo <span className="mono" style={{ fontSize: 11, padding: '1px 6px', background: 'var(--bg-input)', borderRadius: 4 }}>.env</span> y reinicia el servidor.
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16, maxHeight: '38vh', overflowY: 'auto' }}>
          {cases.map((c, i) => (
            <ReviewCard
              key={c.id || i}
              c={c}
              expanded={expanded === i}
              onToggle={() => setExpanded(expanded === i ? -1 : i)}
              showChevron={i > 0}
            />
          ))}
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 12,
          background: mode === 'replace' && existingCount > 0 ? 'rgba(245,158,11,0.06)' : 'var(--bg-input)',
          border: `1px solid ${mode === 'replace' && existingCount > 0 ? 'var(--amber-border)' : 'var(--border)'}`,
          borderRadius: 10, padding: '12px 14px', marginBottom: 16,
        }}>
          <span style={{ width: 28, height: 28, borderRadius: 6, background: 'var(--bg-3)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: mode === 'replace' ? 'var(--amber)' : 'var(--cyan)' }}>
            <I.Bot s={18} />
          </span>
          <div style={{ fontSize: 13, color: 'var(--text-1)', lineHeight: 1.5 }}>
            {mode === 'replace' && existingCount > 0 ? (
              <>Se <span style={{ color: 'var(--amber)', fontWeight: 600 }}>archivarán {existingCount} casos existentes</span> y se crearán <span style={{ color: 'var(--cyan)', fontWeight: 600 }}>{cases.length} nuevos</span> en Linear.</>
            ) : (
              <>Se crearán <span style={{ color: 'var(--cyan)', fontWeight: 600 }}>{cases.length} sub-issues</span> en Linear con label <span className="mono" style={{ padding: '2px 8px', background: 'var(--purple-soft)', color: '#C4B5FD', fontSize: 11, fontWeight: 700, borderRadius: 4 }}>[WORKSHOP-TEST]</span>.</>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 24px', borderTop: '1px solid var(--border)' }}>
        <button onClick={onBack} style={{ background: 'transparent', border: 'none', color: 'var(--cyan)', fontSize: 13, padding: '8px 6px', cursor: 'pointer', fontFamily: 'inherit', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <I.ArrowLeft s={14} /> Volver a editar
        </button>
        <button onClick={handleConfirm} disabled={saving} style={{
          background: saving ? 'var(--cyan-2)' : (mode === 'replace' && existingCount > 0 ? 'var(--amber)' : 'var(--cyan)'),
          color: '#0A1220', border: 'none',
          padding: '10px 18px', borderRadius: 8, fontSize: 13.5, fontWeight: 600,
          cursor: saving ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8,
          fontFamily: 'inherit', opacity: saving ? 0.75 : 1,
          boxShadow: '0 4px 12px rgba(45,217,240,0.25)',
        }}>
          {saving
            ? <><span style={{ width: 14, height: 14, border: '2px solid rgba(10,18,32,0.4)', borderTop: '2px solid #0A1220', borderRadius: '50%', display: 'inline-block', animation: 'spin 0.7s linear infinite' }} /> Guardando en Linear...</>
            : <>{actionLabel} <I.CheckCircle s={16} /></>
          }
        </button>
      </div>
    </ModalShell>
  );
}

function ReviewCard({ c, expanded, onToggle }) {
  return (
    <div style={{
      background: expanded ? 'var(--bg-input)' : 'var(--bg-card-2)',
      border: '1px solid var(--border)',
      borderLeft: expanded ? '3px solid var(--cyan)' : '1px solid var(--border)',
      borderRadius: 10, overflow: 'hidden', transition: 'all 160ms ease',
    }}>
      <div onClick={onToggle} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', cursor: 'pointer', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <span style={{ color: 'var(--green)', display: 'inline-flex', flexShrink: 0 }}><I.CheckCircle s={18} filled /></span>
          {c.type && <TypeBadge type={c.type} />}
          <span style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span className="mono" style={{ color: 'var(--text-3)', fontSize: 11, marginRight: 6 }}>{c.id}</span>
            <span style={{ color: 'var(--text-0)' }}>{c.title}</span>
          </span>
        </div>
        <span style={{ color: 'var(--text-2)', display: 'inline-flex', flexShrink: 0, transform: expanded ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 160ms' }}>
          <I.ChevronDown s={14} />
        </span>
      </div>
      {expanded && (
        <div style={{ padding: '4px 14px 14px 14px' }}>
          <div className="mono" style={{ display: 'grid', gridTemplateColumns: '90px 1fr', rowGap: 4, fontSize: 12, color: 'var(--text-1)', marginBottom: c.depends_on ? 10 : 0 }}>
            <div style={{ color: 'var(--cyan)', fontWeight: 700, letterSpacing: 1 }}>DADO QUE</div><div>{c.given}</div>
            <div style={{ color: 'var(--cyan)', fontWeight: 700, letterSpacing: 1 }}>CUANDO</div><div>{c.when}</div>
            <div style={{ color: 'var(--cyan)', fontWeight: 700, letterSpacing: 1 }}>ENTONCES</div><div>{c.then}</div>
          </div>
          {c.depends_on && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, padding: '6px 10px', background: 'rgba(139,92,246,0.07)', border: '1px solid rgba(139,92,246,0.25)', borderRadius: 6, fontSize: 11.5, color: '#C4B5FD' }}>
              <span style={{ fontWeight: 700, letterSpacing: 0.5 }}>DEPENDE DE:</span>
              <span>{c.depends_on}</span>
            </div>
          )}
          {c.focus_note && (
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 7, marginTop: 8, padding: '7px 10px', background: 'rgba(251,191,36,0.07)', border: '1px solid rgba(251,191,36,0.3)', borderRadius: 6, fontSize: 11.5, color: 'var(--amber)' }}>
              <I.Warning s={13} />
              <span>{c.focus_note}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

window.AIModalFlow = AIModalFlow;
