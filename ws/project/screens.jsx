// Screens: V1 Project Selector, V2 Issues List, V3 Issue Detail

const { useState } = React;

// =================== Linear helpers ===================

function parseGWT(description, keyword) {
  if (!description) return '';
  const pat = new RegExp('\\*\\*' + keyword + '\\*\\*\\s*([^\\n]+)', 'i');
  const m = description.match(pat);
  return m ? m[1].trim() : '';
}

function stripMarkdown(text) {
  if (!text) return '';
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/\\\[[\s\S]*?\\\]/g, '')
    .replace(/^\+\+\+.*$/gm, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isTestIssue(issue) {
  return (issue.labels && issue.labels.nodes && issue.labels.nodes.some(l => l.name === 'WORKSHOP-TEST')) ||
    (issue.title && issue.title.startsWith('[TEST]'));
}

function normalizeText(text) {
  return (text || '').toLowerCase().replace(/[^a-z0-9áéíóúüñ ]+/gi, ' ').replace(/\s+/g, ' ').trim();
}

function inferIssueTarget(bugText, issues) {
  if (!bugText || !issues || !issues.length) return null;
  
  // Buscar ID explícito en el texto (ej: SAAS-1340)
  const idMatch = bugText.match(/([A-Z]+-\d+)/i);
  if (idMatch) {
    const foundIssue = issues.find(i => i.id && i.id.toUpperCase() === idMatch[1].toUpperCase());
    if (foundIssue) return foundIssue;
  }
  
  const normalizedBug = normalizeText(bugText);
  const bugWords = normalizedBug.split(' ').filter(w => w.length > 2);
  if (!bugWords.length) return null;
  const uniqueBugWords = [...new Set(bugWords)];
  
  const normalizeIssueText = issue => normalizeText(`${issue.title} ${issue.description || ''}`);
  const allIssueTexts = issues.map(normalizeIssueText);
  const wordFrequency = {};
  allIssueTexts.forEach(text => {
    new Set(text.split(' ').filter(Boolean)).forEach(word => {
      wordFrequency[word] = (wordFrequency[word] || 0) + 1;
    });
  });
  
  const wordWeight = word => {
    const freq = wordFrequency[word] || 1;
    return 1 + Math.log(issues.length / (1 + freq));
  };
  
  const buildNgrams = (words, size) => {
    const ngrams = [];
    for (let i = 0; i + size <= words.length; i += 1) {
      ngrams.push(words.slice(i, i + size).join(' '));
    }
    return ngrams;
  };
  
  let best = null;
  let bestScore = -Infinity;
  let secondBestScore = -Infinity;
  
  issues.forEach(issue => {
    const issueTitle = normalizeText(issue.title);
    const issueDesc = normalizeText(issue.description || '');
    const issueText = `${issueTitle} ${issueDesc}`.trim();
    const titleTokens = new Set(issueTitle.split(' ').filter(Boolean));
    const textTokens = new Set(issueText.split(' ').filter(Boolean));
    
    let score = 0;
    
    uniqueBugWords.forEach(word => {
      const weight = wordWeight(word);
      if (titleTokens.has(word)) {
        score += 5 * weight;
      } else if (textTokens.has(word)) {
        score += 2 * weight;
      }
    });
    
    // Bonos de frase: coincidencias de bigramas/trigramas y coincidencia exacta del texto completo
    if (issueText.includes(normalizedBug)) {
      score += 20;
    } else {
      const bigrams = buildNgrams(bugWords, 2);
      const trigrams = buildNgrams(bugWords, 3);
      bigrams.forEach(phrase => { if (issueText.includes(phrase)) score += 6; });
      trigrams.forEach(phrase => { if (issueText.includes(phrase)) score += 8; });
    }
    
    if (score > bestScore) {
      secondBestScore = bestScore;
      bestScore = score;
      best = issue;
    } else if (score > secondBestScore) {
      secondBestScore = score;
    }
  });
  
  const minScore = Math.max(5, uniqueBugWords.length * 1.5);
  const confidenceGap = bestScore >= secondBestScore * 1.15;
  return (bestScore >= minScore && confidenceGap) ? best : null;
}

function parseType(description) {
  if (!description) return null;
  const m = description.match(/\*\*Tipo:\*\*\s*([^\n]+)/i);
  if (!m) return null;
  const v = m[1].trim().toLowerCase();
  if (v.includes('happy'))  return 'happy_path';
  if (v.includes('edge'))   return 'edge_case';
  if (v.includes('error'))  return 'error_handling';
  return null;
}

function formatShortText(text, length = 80) {
  const normalized = (text || '').replace(/\s+/g, ' ').trim();
  return normalized.length <= length ? normalized : normalized.slice(0, length).trim() + '…';
}

function mapLinearToRow(li) {
  const priorityToName = { 0: 'Sin Prioridad', 1: 'Urgente', 2: 'Alta', 3: 'Media', 4: 'Baja' };
  const stateType = (li.state && li.state.type) || 'backlog';
  const testCases = (li.children && li.children.nodes ? li.children.nodes : []).filter(isTestIssue);
  return {
    id: li.identifier,
    title: li.title,
    status: (li.state && li.state.name) || 'Backlog',
    statusType: stateType,
    priority: priorityToName[li.priority] || 'Media',
    priorityLevel: li.priority || 0,
    assignee: li.assignee ? (li.assignee.displayName || li.assignee.name || '—').split(' ')[0] : '—',
    assigneeEmoji: '👤',
    tests: testCases.length,
    testsState: testCases.length > 0 ? 'ok' : 'warn',
    isTest: isTestIssue(li),
    _linearId: li.id,
    _url: li.url,
    _children: li.children && li.children.nodes ? li.children.nodes : [],
    description: li.description || '',
    labels: li.labels && li.labels.nodes ? li.labels.nodes.map(l => l.name) : [],
  };
}

// Colores de badge según tipo de estado / prioridad
const STATE_COLOR = { completed: 'green', started: 'cyan', unstarted: 'amber', backlog: 'muted', cancelled: 'muted' };
const PRIORITY_META = {
  0: { label: 'Sin Prioridad', color: 'muted' },
  1: { label: 'Urgente',       color: 'red'   },
  2: { label: 'Alta',          color: 'amber' },
  3: { label: 'Media',         color: 'cyan'  },
  4: { label: 'Baja',          color: 'muted' },
};
// Status de proyecto Linear → etiqueta + variante del pill
const PROJECT_STATUS_MAP = {
  inProgress: { status: 'IN PROGRESS', statusVariant: 'cyan'   },
  planned:    { status: 'PLANNED',      statusVariant: 'purple' },
  paused:     { status: 'PAUSED',       statusVariant: 'amber'  },
  completed:  { status: 'COMPLETED',    statusVariant: 'green'  },
  cancelled:  { status: 'CANCELLED',    statusVariant: 'muted'  },
  backlog:    { status: 'BACKLOG',      statusVariant: 'muted'  },
};

function mapLinearToDetail(li) {
  const allChildren = (li.children && li.children.nodes ? li.children.nodes : []);
  const stateType = li.state && li.state.type;
  const pm = PRIORITY_META[li.priority] || PRIORITY_META[0];
  return {
    id: li.identifier,
    title: li.title,
    description: stripMarkdown(li.description),
    status: (li.state && li.state.name) || 'N/A',
    statusColor: STATE_COLOR[stateType] || 'muted',
    priority: pm.label,
    priorityColor: pm.color,
    url: li.url,
    testCases: allChildren.map(tc => {
      const isTest = isTestIssue(tc);
      const given = parseGWT(tc.description, 'DADO QUE') || parseGWT(tc.description, 'Given') || '';
      const when  = parseGWT(tc.description, 'CUANDO')    || parseGWT(tc.description, 'When')  || '';
      const then  = parseGWT(tc.description, 'ENTONCES')  || parseGWT(tc.description, 'Then')  || '';
      return {
        id: tc.identifier,
        title: tc.title.replace(/^\[TEST\]\s*/i, ''),
        status: (tc.state && tc.state.name) || 'To Do',
        checked: tc.state && tc.state.type === 'completed',
        isTest,
        given, when, then,
        caseType: parseType(tc.description),
        _description: stripMarkdown(tc.description),
        _url: tc.url,
      };
    }),
  };
}

function LoadingSpinner({ label }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 16, padding: 48 }}>
      <div style={{ width: 32, height: 32, border: '3px solid var(--border)', borderTop: '3px solid var(--cyan)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
      <div style={{ color: 'var(--text-2)', fontSize: 13 }}>{label || 'Cargando...'}</div>
    </div>
  );
}

// =================== Shared chrome ===================

function AppShellTopbar({ onLogoClick }) {
  return (
    <header style={shellStyles.topbar}>
      <div style={shellStyles.brand} onClick={onLogoClick}>
        <I.Logo />
        <span style={{ fontWeight: 600, fontSize: 16, letterSpacing: -0.2 }}>QA Copilot</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
        <button style={shellStyles.iconBtn} aria-label="Buscar"><I.Search s={18} /></button>
        <span style={{ color: 'var(--cyan)', fontWeight: 600, fontSize: 14 }}>Beecker</span>
      </div>
    </header>
  );
}

function Sidebar({ active, onNav }) {
  const items = [
    { id: 'dashboard', label: 'DASHBOARD', icon: <I.Dashboard /> },
    { id: 'projects', label: 'PROJECTS', icon: <I.Folder /> },
    { id: 'suites', label: 'TEST SUITES', icon: <I.Beaker /> },
    { id: 'logs', label: 'AUTOMATION LOGS', icon: <I.Play /> },
    { id: 'settings', label: 'SETTINGS', icon: <I.Settings /> },
  ];
  return (
    <aside style={shellStyles.sidebar}>
      <div style={{ fontSize: 11, color: 'var(--text-3)', letterSpacing: 1.5, fontWeight: 600, padding: '0 22px', marginBottom: 18 }}>
        QA COPILOT
      </div>
      <nav style={{ display: 'flex', flexDirection: 'column' }}>
        {items.map(it => {
          const isActive = it.id === active;
          return (
            <button
              key={it.id}
              onClick={() => onNav && onNav(it.id)}
              style={{
                ...shellStyles.navItem,
                color: isActive ? 'var(--cyan)' : 'var(--text-2)',
                background: isActive ? 'rgba(45,217,240,0.07)' : 'transparent',
                borderLeftColor: isActive ? 'var(--cyan)' : 'transparent',
                fontWeight: isActive ? 600 : 500,
              }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 20 }}>{it.icon}</span>
              <span style={{ fontSize: 12, letterSpacing: 1 }}>{it.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

function Footer() {
  return (
    <footer style={shellStyles.footer}>
      <div style={{ color: 'var(--text-3)', fontSize: 12 }}>© 2024 Beecker. AI-Powered Quality Assurance.</div>
      <div style={{ display: 'flex', gap: 28, fontSize: 12, color: 'var(--text-2)' }}>
        <a style={shellStyles.footerLink} href="#">Documentation</a>
        <a style={shellStyles.footerLink} href="#">Support</a>
        <a style={shellStyles.footerLink} href="#">Privacy Policy</a>
      </div>
    </footer>
  );
}

const shellStyles = {
  topbar: {
    height: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '0 28px', borderBottom: '1px solid var(--border)', background: 'var(--bg-1)',
    flexShrink: 0,
  },
  brand: { display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', color: 'var(--cyan)' },
  iconBtn: {
    background: 'transparent', border: 'none', color: 'var(--text-1)', cursor: 'pointer',
    padding: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', borderRadius: 6,
  },
  sidebar: {
    width: 220, background: 'var(--bg-1)', borderRight: '1px solid var(--border)',
    padding: '24px 0', flexShrink: 0,
  },
  navItem: {
    width: '100%', display: 'flex', alignItems: 'center', gap: 14,
    padding: '12px 22px', background: 'transparent', border: 'none',
    borderLeft: '3px solid transparent', cursor: 'pointer', textAlign: 'left',
    transition: 'background 120ms',
  },
  footer: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '18px 32px', borderTop: '1px solid var(--border)', background: 'var(--bg-1)',
    flexShrink: 0,
  },
  footerLink: { color: 'var(--text-2)', textDecoration: 'underline', textDecorationColor: 'rgba(255,255,255,0.15)' },
};

// =================== V1: Project Selector ===================

function ProjectSelector({ onPickProject, projectCounts, projectMeta }) {
  const [search, setSearch] = useState('');
  const filtered = PROJECTS.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div data-screen-label="01 Project Selector" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, animation: 'fade-in 200ms ease' }}>
      <AppShellTopbar />
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <Sidebar active="projects" />
        <main style={{ flex: 1, padding: '40px 56px', overflowY: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 32, marginBottom: 36 }}>
            <div>
              <h1 style={{ fontSize: 30, fontWeight: 700, margin: 0, marginBottom: 10, letterSpacing: -0.5 }}>Selecciona un proyecto</h1>
              <p style={{ color: 'var(--text-2)', maxWidth: 520, margin: 0, fontSize: 13.5, lineHeight: 1.55 }}>
                Bienvenido de nuevo. Gestiona tus pipelines de automatización y supervisa el progreso de tus agentes inteligentes.
              </p>
            </div>
            <div style={{ position: 'relative', width: 280, flexShrink: 0 }}>
              <I.Search s={16} />
              <span style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)', display: 'inline-flex' }}>
                <I.Search s={16} />
              </span>
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar proyecto..."
                style={{
                  width: '100%', height: 40, paddingLeft: 38, paddingRight: 14,
                  background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 8,
                  color: 'var(--text-0)', fontSize: 13, outline: 'none', fontFamily: 'inherit',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20 }}>
            {filtered.map(p => {
              const counts = (projectCounts && projectCounts[p.id]) || {};
              const meta   = (projectMeta   && projectMeta[p.id])   || {};
              // Status real desde Linear
              const statusOverride = meta.status
                ? (PROJECT_STATUS_MAP[meta.status.type] || {})
                : {};
              // Agente = lead del proyecto en Linear
              const agentOverride = meta.lead
                ? { agent: (meta.lead.displayName || meta.lead.name || '').split(' ')[0] }
                : {};
              const enriched = { ...p, ...counts, ...statusOverride, ...agentOverride };
              return <ProjectCard key={p.id} p={enriched} onClick={() => onPickProject(p.id)} />;
            })}
          </div>
        </main>
      </div>
      <Footer />
    </div>
  );
}

function ProjectCard({ p, onClick }) {
  const [hover, setHover] = useState(false);
  const Icon = p.icon === 'store' ? I.Store : p.icon === 'box' ? I.Box : p.icon === 'dollar' ? I.Dollar : I.Globe;

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: 'var(--bg-card)',
        border: `1px solid ${hover ? 'var(--cyan-border)' : 'var(--border)'}`,
        borderRadius: 12,
        padding: 22,
        cursor: 'pointer',
        transition: 'all 160ms ease',
        transform: hover ? 'translateY(-2px)' : 'translateY(0)',
        boxShadow: hover ? '0 12px 32px rgba(0,0,0,0.4), 0 0 0 1px rgba(45,217,240,0.1)' : '0 1px 0 rgba(255,255,255,0.02)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18 }}>
        <div style={{ width: 44, height: 44, borderRadius: 10, background: p.iconBg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: p.iconColor }}>
          <Icon s={22} />
        </div>
        <StatusPill variant={p.statusVariant}>{p.status}</StatusPill>
      </div>
      <h3 style={{ fontSize: 19, fontWeight: 600, margin: 0, marginBottom: 4, letterSpacing: -0.3 }}>{p.name}</h3>
      <div style={{ color: 'var(--text-2)', fontSize: 13, marginBottom: 16 }}>{p.subtitle}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-2)', marginBottom: 16 }}>
        <span style={{ fontSize: 14 }}>{p.agentEmoji}</span>
        <span style={{ fontWeight: 600, color: 'var(--text-1)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{p.agent}</span>
        <span style={{ color: 'var(--text-3)' }}>•</span>
        <span>Agente de IA</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 18 }}>
        <Stat label="Issues" value={p.issues} />
        <Stat label="Tests" value={p.tests} />
      </div>
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-3)', letterSpacing: 1, marginBottom: 6, fontWeight: 600 }}>
          <span>COBERTURA</span>
          <span style={{ color: p.coverage > 0 ? 'var(--cyan)' : 'var(--text-3)' }}>{p.coverage}%</span>
        </div>
        <div style={{ height: 5, background: 'var(--bg-input)', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{
            height: '100%', width: `${p.coverage}%`,
            background: 'linear-gradient(90deg, #2DD9F0, #1FB8CC)', borderRadius: 4,
            transition: 'width 400ms ease',
          }} />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 8, padding: '10px 14px' }}>
      <div style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 600, letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2, letterSpacing: -0.5 }}>{value}</div>
    </div>
  );
}

function StatusPill({ children, variant = 'cyan' }) {
  const map = {
    cyan: { bg: 'var(--cyan-soft)', color: 'var(--cyan)', border: 'var(--cyan-border)' },
    purple: { bg: 'var(--purple-soft)', color: '#A78BFA', border: 'rgba(139,92,246,0.4)' },
    green: { bg: 'var(--green-soft)', color: '#4ADE80', border: 'var(--green-border)' },
    amber: { bg: 'var(--amber-soft)', color: '#FBBF24', border: 'var(--amber-border)' },
    red: { bg: 'var(--red-soft)', color: '#F87171', border: 'var(--red-border)' },
    muted: { bg: 'rgba(255,255,255,0.04)', color: 'var(--text-2)', border: 'var(--border-strong)' },
  };
  const s = map[variant] || map.cyan;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', padding: '3px 10px',
      fontSize: 10, fontWeight: 700, letterSpacing: 1, borderRadius: 999,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`, textTransform: 'uppercase',
    }}>
      {children}
    </span>
  );
}

// =================== V2: Issues List ===================

function IssuesList({ project, linearProjectName, linearIssues, loading, onBack, onPickIssue, onRefresh }) {
  const [search, setSearch] = useState('');
  const [lastUpdated, setLastUpdated] = useState(null);

  // Auto-refresh every 30 seconds
  React.useEffect(() => {
    if (!onRefresh) return;
    setLastUpdated(new Date());
    const id = setInterval(() => { onRefresh(); setLastUpdated(new Date()); }, 30000);
    return () => clearInterval(id);
  }, []);

  // Mark time when new data arrives
  React.useEffect(() => {
    if (linearIssues) setLastUpdated(new Date());
  }, [linearIssues]);

  const issues = linearIssues
    ? linearIssues.map(mapLinearToRow)
    : (window.ISSUES || []).map(issue => ({ ...issue, _linearId: issue.id, description: issue.description || '', _children: [] }));
  const visibleIssues = issues.filter(i => !i.isTest);
  const filtered = visibleIssues.filter(i =>
    i.title.toLowerCase().includes(search.toLowerCase()) || i.id.toLowerCase().includes(search.toLowerCase())
  );

  const total = issues.length;
  const testedCount = issues.reduce((sum, issue) => sum + (issue.tests || 0), 0);
  const untestedCount = total - testedCount;
  const coverage = total > 0 ? Math.round((testedCount / total) * 100) : 0;
  const visibleCount = filtered.length;
  const [bugReporterOpen, setBugReporterOpen] = useState(false);
  const [reporterMessage, setReporterMessage] = useState('');
  const [coverageView, setCoverageView] = useState(false);

  const assignableIssues = visibleIssues;

  function handleBugReporterClose() {
    setBugReporterOpen(false);
  }

  function handleBugReporterSuccess(message) {
    setReporterMessage(message);
    setBugReporterOpen(false);
    if (onRefresh) onRefresh();
  }

  return (
    <div data-screen-label="02 Issues List" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, animation: 'fade-in 200ms ease' }}>
      <header style={{
        height: 60, display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center',
        padding: '0 28px', borderBottom: '1px solid var(--border)', background: 'var(--bg-1)', flexShrink: 0,
      }}>
        <button onClick={onBack} style={{
          background: 'transparent', border: 'none', color: 'var(--text-1)', cursor: 'pointer',
          display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, padding: 0, justifySelf: 'start',
        }}>
          <I.ArrowLeft s={16} /> Proyectos
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, fontWeight: 500 }}>
          <span style={{ fontSize: 18 }}>{project.agentEmoji}</span>
          <span style={{ color: 'var(--cyan)', fontWeight: 600, textTransform: 'capitalize' }}>{project.agent}</span>
          <span style={{ color: 'var(--text-3)' }}>—</span>
          <span style={{ color: 'var(--text-0)' }}>{linearProjectName || project.name}</span>
        </div>
        <div style={{ justifySelf: 'end', display: 'flex', alignItems: 'center', gap: 12 }}>
          {lastUpdated && (
            <span style={{ fontSize: 11, color: 'var(--text-3)' }}>
              Actualizado {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          {onRefresh && (
            <button
              onClick={() => { onRefresh(); setLastUpdated(new Date()); }}
              disabled={loading}
              title="Recargar desde Linear"
              style={{
                background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 6,
                color: loading ? 'var(--text-3)' : 'var(--cyan)', cursor: loading ? 'not-allowed' : 'pointer',
                padding: '5px 8px', display: 'inline-flex', alignItems: 'center', gap: 6,
                fontSize: 12, fontWeight: 600,
              }}
            >
              <span style={{ display: 'inline-flex', animation: loading ? 'spin 0.8s linear infinite' : 'none' }}>
                <I.Refresh s={14} />
              </span>
              {loading ? 'Cargando...' : 'Actualizar'}
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--cyan)', fontWeight: 600 }}>
            <I.Logo s={22} /><span>Beecker</span>
          </div>
        </div>
      </header>

      <main style={{ flex: 1, padding: '28px 36px', overflowY: 'auto', background: 'var(--bg-0)' }}>
        {/* Stat cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 16, marginBottom: 24 }}>
          <BigStat label="TOTAL ISSUES" value={String(total)} suffix="Items" />
          <BigStat label="TESTED" value={String(testedCount)} badge={<StatusPill variant="green">Con tests ✓</StatusPill>} />
          <BigStat label="UNTESTED" value={String(untestedCount)} badge={<StatusPill variant="amber">Sin tests ⚠</StatusPill>} />
          <BigStat label="COBERTURA" valueNode={
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
              <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: -1, color: 'var(--cyan)' }}>{coverage}%</div>
              <div style={{ fontSize: 12, color: 'var(--text-2)' }}>Target: <span style={{ color: 'var(--text-1)' }}>80%</span></div>
            </div>
          } afterValue={
            <div style={{ height: 4, background: 'var(--bg-input)', borderRadius: 4, marginTop: 10, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: coverage + '%', background: 'linear-gradient(90deg, #2DD9F0, #1FB8CC)' }} />
            </div>
          } />
        </div>

        <div style={{ marginBottom: 24 }}>
          <BugReporterCard
            issues={assignableIssues}
            message={reporterMessage}
            onOpen={() => setBugReporterOpen(true)}
          />
        </div>

        {bugReporterOpen && (
          <BugReporterModal
            issues={assignableIssues}
            onClose={handleBugReporterClose}
            onSuccess={handleBugReporterSuccess}
          />
        )}

        {/* View toggle */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {[
            { id: false, label: 'Lista de Issues' },
            { id: true,  label: 'Mapa de Cobertura' },
          ].map(tab => (
            <button key={String(tab.id)} onClick={() => setCoverageView(tab.id)} style={{
              padding: '7px 14px', borderRadius: 7, cursor: 'pointer', fontSize: 12,
              fontFamily: 'inherit', transition: 'all 120ms',
              background: coverageView === tab.id ? 'var(--cyan-soft)' : 'var(--bg-card)',
              border: '1px solid ' + (coverageView === tab.id ? 'var(--cyan-border)' : 'var(--border)'),
              color: coverageView === tab.id ? 'var(--cyan)' : 'var(--text-1)',
              fontWeight: coverageView === tab.id ? 700 : 400,
            }}>{tab.label}</button>
          ))}
        </div>

        {coverageView ? (
          <CoverageMap issues={visibleIssues} />
        ) : (
          <>
            {/* Filters */}
            <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
              <div style={{ position: 'relative', width: 280 }}>
                <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)', display: 'inline-flex' }}>
                  <I.Search s={14} />
                </span>
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Buscar issues..."
                  style={{
                    width: '100%', height: 38, paddingLeft: 34, paddingRight: 12,
                    background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: 8,
                    color: 'var(--text-0)', fontSize: 13, outline: 'none', fontFamily: 'inherit',
                  }}
                />
              </div>
              <FilterDropdown label="Estado" />
              <FilterDropdown label="Prioridad" />
            </div>

            {/* Table */}
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '110px 1fr 130px 120px 120px', alignItems: 'center', padding: '12px 18px', borderBottom: '1px solid var(--border)', fontSize: 11, color: 'var(--text-3)', fontWeight: 600, letterSpacing: 1 }}>
                <div>ID</div>
                <div>TÍTULO</div>
                <div>ESTADO</div>
                <div>PRIORIDAD</div>
                <div>ASIGNADO</div>
              </div>
              {loading && !linearIssues ? (
                <LoadingSpinner label="Cargando issues desde Linear..." />
              ) : filtered.length === 0 ? (
                <div style={{ padding: '32px 18px', textAlign: 'center', color: 'var(--text-3)', fontSize: 13 }}>No se encontraron issues</div>
              ) : (
                filtered.map((issue, i) => (
                  <IssueRow key={issue.id} issue={issue} onClick={() => onPickIssue(issue._linearId || null)} isLast={i === filtered.length - 1} />
                ))
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px', fontSize: 12, color: 'var(--text-2)' }}>
                <div>Mostrando {visibleCount} de {total} issues {linearIssues ? '(Linear)' : ''}</div>
                <Pagination />
              </div>
            </div>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

function BigStat({ label, value, suffix, badge, valueNode, afterValue }) {
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, padding: '16px 18px' }}>
      <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 10 }}>{label}</div>
      {valueNode || (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: -1 }}>{value}</div>
          {suffix && <div style={{ color: 'var(--text-2)', fontSize: 13 }}>{suffix}</div>}
          {badge && <div>{badge}</div>}
        </div>
      )}
      {afterValue}
    </div>
  );
}

function BugReporterCard({ issues, message, onOpen }) {
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--cyan-border)', borderRadius: 10, padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5 }}>BUG REPORTER AGÉNTICO</div>
          <div style={{ marginTop: 8, fontSize: 14, fontWeight: 600, color: 'var(--text-0)' }}>Describe aquí un fallo en lenguaje natural y el agente lo correlaciona con un issue existente.</div>
        </div>
        <button
          onClick={onOpen}
          style={{
            background: 'linear-gradient(135deg, #2DD9F0 0%, #8B5CF6 100%)',
            border: 'none', borderRadius: 8, color: '#0A1220', padding: '10px 18px', fontWeight: 700,
            cursor: 'pointer', fontSize: 13,
          }}
        >Abrir Bug Reporter</button>
      </div>
      <div style={{ color: 'var(--text-2)', fontSize: 13, lineHeight: 1.6 }}>
        El agente infiere el issue adecuado de forma automática. Si ya existe cobertura, no se crea ningún sub-issue duplicado.
      </div>
      {message ? (
        <div style={{ padding: '12px 14px', background: 'rgba(34,197,94,0.12)', border: '1px solid rgba(34,197,94,0.25)', borderRadius: 8, color: 'var(--green)' }}>
          {message}
        </div>
      ) : null}
    </div>
  );
}

// =================== Coverage Map ===================

function CoverageMap({ issues }) {
  const [filter, setFilter] = useState('all');

  const nonTest = issues.filter(i => !i.isTest);
  const covered = nonTest.filter(i => (i.tests || 0) > 0);
  const uncovered = nonTest.filter(i => !(i.tests > 0));
  const pct = nonTest.length > 0 ? Math.round((covered.length / nonTest.length) * 100) : 0;

  const displayed = filter === 'covered' ? covered : filter === 'uncovered' ? uncovered : nonTest;

  const filterTabs = [
    { id: 'all',       label: 'Todos',      count: nonTest.length,   activeColor: 'var(--cyan)',  activeBg: 'var(--cyan-soft)',           activeBorder: 'var(--cyan-border)'           },
    { id: 'covered',   label: 'Con Tests',  count: covered.length,   activeColor: '#4ADE80',     activeBg: 'rgba(74,222,128,0.10)',      activeBorder: 'rgba(74,222,128,0.35)'        },
    { id: 'uncovered', label: 'Sin Tests',  count: uncovered.length, activeColor: '#F87171',     activeBg: 'rgba(248,113,113,0.10)',     activeBorder: 'rgba(248,113,113,0.35)'       },
  ];

  return (
    <div>
      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 20 }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 18px' }}>
          <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 8 }}>CON COBERTURA</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 30, fontWeight: 700, color: '#4ADE80' }}>{covered.length}</span>
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>de {nonTest.length} issues</span>
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 18px' }}>
          <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 8 }}>DEUDA DE QA</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 30, fontWeight: 700, color: '#F87171' }}>{uncovered.length}</span>
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>sin tests</span>
          </div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderLeft: '3px solid var(--cyan)', borderRadius: 10, padding: '14px 18px' }}>
          <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 8 }}>COBERTURA TOTAL</div>
          <div style={{ fontSize: 30, fontWeight: 700, color: 'var(--cyan)', marginBottom: 8 }}>{pct}%</div>
          <div style={{ height: 4, background: 'var(--bg-input)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: pct + '%', background: 'linear-gradient(90deg, #2DD9F0, #1FB8CC)', transition: 'width 500ms ease' }} />
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        {filterTabs.map(tab => {
          const active = filter === tab.id;
          return (
            <button key={tab.id} onClick={() => setFilter(tab.id)} style={{
              padding: '6px 14px', borderRadius: 8, cursor: 'pointer', fontSize: 12,
              fontFamily: 'inherit', transition: 'all 120ms',
              background: active ? tab.activeBg : 'var(--bg-card)',
              border: '1px solid ' + (active ? tab.activeBorder : 'var(--border)'),
              color: active ? tab.activeColor : 'var(--text-1)',
              fontWeight: active ? 700 : 400,
              display: 'inline-flex', alignItems: 'center', gap: 7,
            }}>
              {tab.label}
              <span style={{ padding: '1px 6px', borderRadius: 99, background: 'rgba(255,255,255,0.07)', fontSize: 11, fontWeight: 700 }}>{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* Grid */}
      {displayed.length === 0 ? (
        <div style={{ padding: '40px 20px', textAlign: 'center', background: 'var(--bg-card)', border: '1px dashed var(--border)', borderRadius: 10 }}>
          <div style={{ fontSize: 26, marginBottom: 8 }}>{filter === 'uncovered' ? '🎯' : '📭'}</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)', marginBottom: 4 }}>
            {filter === 'covered' ? 'Aún no hay issues con tests' : filter === 'uncovered' ? '¡Sin deuda de QA! Todo está cubierto.' : 'Sin issues'}
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          {displayed.map(issue => {
            const hasCov = (issue.tests || 0) > 0;
            const stateVariant = { started: 'cyan', completed: 'green' }[issue.statusType] || 'muted';
            return (
              <div key={issue.id} style={{
                background: 'var(--bg-card)', border: '1px solid var(--border)',
                borderLeft: '3px solid ' + (hasCov ? '#4ADE80' : '#F87171'),
                borderRadius: 10, padding: '14px 16px',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                  <span className="mono" style={{ fontSize: 11, color: '#A78BFA' }}>{issue.id}</span>
                  {hasCov ? (
                    <span style={{ padding: '2px 8px', background: 'rgba(74,222,128,0.12)', color: '#4ADE80', border: '1px solid rgba(74,222,128,0.3)', borderRadius: 5, fontSize: 10, fontWeight: 700 }}>
                      ✓ {issue.tests} test{issue.tests !== 1 ? 's' : ''}
                    </span>
                  ) : (
                    <span style={{ padding: '2px 8px', background: 'rgba(248,113,113,0.10)', color: '#F87171', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 5, fontSize: 10, fontWeight: 700 }}>
                      SIN TESTS
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-0)', lineHeight: 1.4, marginBottom: 10, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {issue.title}
                </div>
                <StatusPill variant={stateVariant}>{issue.status}</StatusPill>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const BUG_TYPES = [
  { id: 'Bug',                label: 'Bug',                color: '#EF4444' },
  { id: 'ExecutionDomain',    label: 'ExecutionDomain',    color: '#F59E0B' },
  { id: 'IncomingDomain',     label: 'IncomingDomain',     color: '#EAB308' },
  { id: 'PresentationDomain', label: 'PresentationDomain', color: '#F97316' },
  { id: 'ValidationDomain',   label: 'ValidationDomain',   color: '#FB923C' },
  { id: 'platform-backend',   label: 'platform-backend',   color: '#22C55E' },
  { id: 'platform-frontend',  label: 'platform-frontend',  color: '#EC4899' },
];

const PROGRESS_STEPS = [
  { key: 'generating',     label: 'Generando casos de prueba con IA' },
  { key: 'creating',       label: 'Creando sub-issue del bug en Linear' },
  { key: 'creating_tests', label: 'Creando casos de prueba como sub-issues' },
  { key: 'done',           label: 'Completado' },
];
const PROGRESS_ORDER = ['generating', 'creating', 'creating_tests', 'done'];

function BugReporterModal({ issues, onClose, onSuccess }) {
  const [wizardStep, setWizardStep] = useState(1); // 1: form | 2: select issue | 3: progress
  const [bugType, setBugType] = useState(null);
  const [description, setDescription] = useState('');
  const [searching, setSearching] = useState(false);
  const [matchedIssues, setMatchedIssues] = useState([]);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [liveSuggestions, setLiveSuggestions] = useState([]);
  const [previewPick, setPreviewPick] = useState(null);
  const [suggestedIssues, setSuggestedIssues] = useState([]);
  const [progressStep, setProgressStep] = useState('idle');
  const [error, setError] = useState(null);

  // Live preview: update as user types or changes domain
  React.useEffect(() => {
    setPreviewPick(null);
    const text = description.trim();
    if (!text && !bugType) { setLiveSuggestions([]); return; }
    const timer = setTimeout(() => {
      let pool = issues.filter(iss => !iss.isTest);
      if (bugType) pool = pool.filter(iss => iss.labels && iss.labels.some(l => l === bugType));
      if (text) {
        const keyMatch = inferIssueTarget(text, pool.length ? pool : issues.filter(iss => !iss.isTest));
        if (keyMatch) pool = [keyMatch, ...pool.filter(i => i.id !== keyMatch.id)];
      }
      setLiveSuggestions(pool.slice(0, 4));
    }, 350);
    return () => clearTimeout(timer);
  }, [description, bugType]);

  async function handleSearch() {
    if (!description.trim()) return;
    setSearching(true);
    setError(null);

    const keywordMatch = inferIssueTarget(description, issues);
    let matched = keywordMatch ? [keywordMatch] : [];

    try {
      const issueList = issues.map(iss => ({ id: iss.id, title: iss.title }));
      const res = await fetch('/api/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bugText: description, issues: issueList, domain: bugType }),
      });
      if (res.ok) {
        const data = await res.json();
        const aiIds = data.issueIds || [];
        const allIds = [...new Set([...(keywordMatch ? [keywordMatch.id] : []), ...aiIds])];
        matched = allIds.map(id => issues.find(iss => iss.id === id)).filter(Boolean);
      }
    } catch (_) {}

    // When no description match found, suggest issues that carry the selected domain label
    let suggestions = [];
    if (matched.length === 0 && bugType) {
      suggestions = issues
        .filter(iss => !iss.isTest && iss.labels && iss.labels.some(l => l === bugType))
        .slice(0, 6);
    }

    setMatchedIssues(matched);
    setSuggestedIssues(suggestions);
    setSelectedIssue(matched.length === 1 ? matched[0] : null);
    setSearching(false);
    setWizardStep(2);
  }

  async function handleCreate(issueOverride) {
    const issue = issueOverride || selectedIssue;
    if (!issue) return;
    setSelectedIssue(issue);
    setWizardStep(3);
    setError(null);

    const bugTypeInfo = bugType ? BUG_TYPES.find(t => t.id === bugType) : null;
    const title = (bugTypeInfo ? bugTypeInfo.label + ' Bug: ' : 'Bug: ') + formatShortText(description, 60);

    try {
      setProgressStep('generating');
      let generatedCases = [];
      try {
        const genRes = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ issueId: issue.id, issueTitle: title, description, focus: 'error', count: 3 }),
        });
        if (genRes.ok) {
          const genData = await genRes.json();
          if (genData.cases) generatedCases = genData.cases;
        }
      } catch (_) {}

      setProgressStep('creating');
      if (!window.LinearAPI) throw new Error('LinearAPI no disponible.');
      const descPayload = [
        bugTypeInfo ? '**Dominio:** ' + bugTypeInfo.label : null,
        '## Descripción\n' + description,
        '**Issue relacionado:** ' + issue.id + ' — ' + issue.title,
      ].filter(Boolean).join('\n\n');

      await window.LinearAPI.createChildIssue({
        parentId: issue._linearId || issue.id,
        title,
        description: descPayload,
      });

      if (generatedCases.length > 0) {
        setProgressStep('creating_tests');
        const parentLinearId = issue._linearId || issue.id;
        const typeLabel = { happy_path: 'Happy Path', edge_case: 'Edge Case', error_handling: 'Error Handling' };
        for (const c of generatedCases) {
          const parts = [];
          if (c.type && typeLabel[c.type]) parts.push('**Tipo:** ' + typeLabel[c.type]);
          parts.push('**DADO QUE** ' + c.given);
          parts.push('**CUANDO** ' + c.when);
          parts.push('**ENTONCES** ' + c.then);
          if (c.explanation) parts.push('---\n**Explicación:** ' + c.explanation);
          await window.LinearAPI.createTestCase({ parentId: parentLinearId, title: c.title, description: parts.join('\n\n') });
        }
      }

      setProgressStep('done');
      const msg = '✅ Bug creado en ' + issue.id + (generatedCases.length > 0 ? ' con ' + generatedCases.length + ' caso' + (generatedCases.length !== 1 ? 's' : '') + ' de prueba' : '');
      setTimeout(() => onSuccess(msg), 900);
    } catch (err) {
      setError(err.message || 'Error al crear el bug.');
      setProgressStep('idle');
      setWizardStep(2);
    }
  }

  const modalShell = (width, children) => (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(10,18,32,0.78)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ width, maxWidth: '100%', maxHeight: 'calc(100vh - 48px)', background: 'var(--bg-1)', border: '1px solid var(--border)', borderRadius: 16, overflow: 'hidden', boxShadow: '0 32px 80px rgba(0,0,0,0.4)', display: 'flex', flexDirection: 'column' }}>
        {children}
      </div>
    </div>
  );

  const modalHeader = (title, subtitle, showClose) => (
    <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-0)' }}>{title}</div>
        {subtitle && <div style={{ marginTop: 3, fontSize: 11, color: 'var(--text-3)', letterSpacing: 0.3 }}>{subtitle}</div>}
      </div>
      {showClose && <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: 'var(--text-2)', cursor: 'pointer', fontSize: 20, lineHeight: 1, padding: 4 }}>&times;</button>}
    </div>
  );

  // ── STEP 1: Bug form ─────────────────────────────────────────────
  if (wizardStep === 1) return modalShell(620, <>
    {modalHeader('🐛 Reportar Bug', 'Paso 1 de 2 — Tipo y descripción del problema', true)}
    <div style={{ padding: '16px 24px 20px', display: 'grid', gap: 14 }}>

      <div>
        <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 8 }}>DOMINIO</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
          {BUG_TYPES.map(t => {
            const sel = bugType === t.id;
            return (
              <button key={t.id} onClick={() => setBugType(sel ? null : t.id)} style={{
                padding: '5px 11px', borderRadius: 7,
                border: '1px solid ' + (sel ? t.color : 'var(--border)'),
                background: sel ? t.color + '22' : 'var(--bg-card)',
                color: sel ? t.color : 'var(--text-1)',
                cursor: 'pointer', fontSize: 12, fontWeight: sel ? 700 : 400,
                display: 'inline-flex', alignItems: 'center', gap: 6,
                fontFamily: 'inherit', transition: 'all 120ms',
              }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: t.color, display: 'inline-block', flexShrink: 0 }} />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 7 }}>
          DESCRIPCIÓN DEL FALLO <span style={{ color: '#F87171' }}>*</span>
        </div>
        <textarea
          value={description}
          onChange={e => setDescription(e.target.value)}
          placeholder="Describe el comportamiento incorrecto. Puedes escribir en español o inglés."
          style={{ width: '100%', height: 78, resize: 'none', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, color: 'var(--text-0)', padding: '10px 14px', fontSize: 13, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }}
        />
        <div style={{ marginTop: 3, fontSize: 11, color: 'var(--text-3)' }}>{description.trim().length} caracteres</div>
      </div>

      {liveSuggestions.length > 0 && (
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 7, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>ISSUES RELACIONADOS{bugType ? ' · ' + bugType : ''}</span>
            {previewPick && <span style={{ color: 'var(--cyan)', fontWeight: 400, letterSpacing: 0 }}>— seleccionado: {previewPick.id}</span>}
          </div>
          <div style={{ display: 'grid', gap: 5 }}>
            {liveSuggestions.map(issue => {
              const isPicked = previewPick && previewPick.id === issue.id;
              const stateVariant = { started: 'cyan', completed: 'green' }[issue.statusType] || 'muted';
              return (
                <div key={issue.id} onClick={() => setPreviewPick(isPicked ? null : issue)} style={{
                  padding: '7px 12px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 10,
                  cursor: 'pointer', transition: 'all 120ms',
                  background: isPicked ? 'rgba(45,217,240,0.07)' : 'var(--bg-card)',
                  border: '1px solid ' + (isPicked ? 'rgba(45,217,240,0.5)' : 'var(--border)'),
                  borderLeft: '3px solid ' + (isPicked ? 'var(--cyan)' : 'var(--border-strong)'),
                }}>
                  <span style={{ color: isPicked ? 'var(--cyan)' : 'var(--text-3)', fontSize: 13, flexShrink: 0 }}>{isPicked ? '◉' : '○'}</span>
                  <span className="mono" style={{ fontSize: 11, color: '#A78BFA', flexShrink: 0 }}>{issue.id}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{issue.title}</span>
                  <StatusPill variant={stateVariant}>{issue.status}</StatusPill>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button onClick={onClose} style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-1)', padding: '9px 16px', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit' }}>Cancelar</button>
        {previewPick ? (
          <button onClick={() => handleCreate(previewPick)} style={{
            background: 'linear-gradient(135deg, #2DD9F0 0%, #8B5CF6 100%)',
            border: 'none', borderRadius: 8, color: '#0A1220',
            padding: '9px 20px', fontWeight: 700, cursor: 'pointer',
            fontSize: 13, fontFamily: 'inherit',
          }}>
            Crear bug en {previewPick.id} →
          </button>
        ) : (
          <button onClick={handleSearch} disabled={!description.trim() || searching} style={{
            background: description.trim() && !searching ? 'linear-gradient(135deg, #2DD9F0 0%, #8B5CF6 100%)' : 'rgba(139,92,246,0.3)',
            border: 'none', borderRadius: 8,
            color: description.trim() && !searching ? '#0A1220' : 'rgba(10,18,32,0.5)',
            padding: '9px 20px', fontWeight: 700, cursor: description.trim() && !searching ? 'pointer' : 'not-allowed',
            fontSize: 13, fontFamily: 'inherit',
          }}>
            {searching ? '🔍 Buscando...' : 'Buscar issues relacionados →'}
          </button>
        )}
      </div>
    </div>
  </>);

  // ── STEP 2: Issue selection ──────────────────────────────────────
  if (wizardStep === 2) return modalShell(640, <>
    {modalHeader('🔍 Issues Relacionados', 'Paso 2 de 2 — Selecciona el issue al que pertenece el bug', true)}
    <div style={{ padding: '22px 24px', display: 'grid', gap: 16, overflowY: 'auto', flex: 1 }}>

      {(() => {
        const bugTypeInfo = bugType ? BUG_TYPES.find(t => t.id === bugType) : null;
        return (
          <div style={{ padding: '10px 14px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 13, color: 'var(--text-2)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            {bugTypeInfo && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 9px', borderRadius: 5, background: bugTypeInfo.color + '22', border: '1px solid ' + bugTypeInfo.color + '55', fontSize: 11, color: bugTypeInfo.color, fontWeight: 700, flexShrink: 0 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: bugTypeInfo.color, display: 'inline-block' }} />
                {bugTypeInfo.label}
              </span>
            )}
            <span>{formatShortText(description, 110)}</span>
          </div>
        );
      })()}

      {matchedIssues.length === 0 ? (
        suggestedIssues.length > 0 ? (
          <div>
            <div style={{ padding: '11px 14px', background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.25)', borderRadius: 8, fontSize: 13, color: '#FBBF24', marginBottom: 12 }}>
              ⚠️ No se encontraron issues que coincidan con tu descripción. ¿Te referías a alguno de estos del dominio <strong>{bugType}</strong>?
            </div>
            <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 10 }}>SUGERENCIAS — {bugType}</div>
            <div style={{ display: 'grid', gap: 8, maxHeight: 270, overflowY: 'auto' }}>
              {suggestedIssues.map(issue => {
                const sel = selectedIssue && selectedIssue.id === issue.id;
                const stateVariant = { started: 'cyan', completed: 'green' }[issue.statusType] || 'muted';
                return (
                  <div key={issue.id} onClick={() => setSelectedIssue(issue)} style={{
                    padding: '13px 15px', borderRadius: 10, cursor: 'pointer', transition: 'all 130ms',
                    background: sel ? 'rgba(251,191,36,0.07)' : 'var(--bg-card)',
                    border: '1px solid ' + (sel ? 'rgba(251,191,36,0.5)' : 'var(--border)'),
                    borderLeft: '3px solid ' + (sel ? '#FBBF24' : 'var(--border-strong)'),
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        <span style={{ color: sel ? '#FBBF24' : 'var(--text-3)', fontSize: 14, flexShrink: 0 }}>{sel ? '◉' : '○'}</span>
                        <span className="mono" style={{ fontSize: 11, color: '#A78BFA', flexShrink: 0 }}>{issue.id}</span>
                        <span style={{ fontSize: 13, color: 'var(--text-0)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{issue.title}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                        {(issue.tests || 0) > 0 && (
                          <span style={{ fontSize: 10, padding: '2px 6px', background: 'rgba(74,222,128,0.12)', color: '#4ADE80', border: '1px solid rgba(74,222,128,0.3)', borderRadius: 4, fontWeight: 700 }}>
                            {issue.tests} tests
                          </span>
                        )}
                        <span style={{ fontSize: 10, padding: '2px 6px', background: 'rgba(251,191,36,0.12)', color: '#FBBF24', border: '1px solid rgba(251,191,36,0.3)', borderRadius: 4, fontWeight: 700 }}>SUGERENCIA</span>
                        <StatusPill variant={stateVariant}>{issue.status}</StatusPill>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div style={{ padding: '32px 20px', textAlign: 'center', background: 'var(--bg-card)', border: '1px dashed var(--border)', borderRadius: 10 }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>🔎</div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)', marginBottom: 6 }}>No se encontraron issues relacionados</div>
            <div style={{ fontSize: 12, color: 'var(--text-3)' }}>{bugType ? 'No hay issues con el dominio ' + bugType + '. Intenta otra descripción o selecciona otro dominio.' : 'Intenta reformular la descripción con palabras clave del proyecto.'}</div>
          </div>
        )
      ) : (
        <div>
          <div style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 10 }}>
            {matchedIssues.length} ISSUE{matchedIssues.length !== 1 ? 'S' : ''} ENCONTRADO{matchedIssues.length !== 1 ? 'S' : ''}
            {matchedIssues.length > 1 && <span style={{ color: 'var(--cyan)', marginLeft: 8, fontWeight: 400, letterSpacing: 0 }}>— Selecciona uno</span>}
          </div>
          <div style={{ display: 'grid', gap: 8, maxHeight: 290, overflowY: 'auto' }}>
            {matchedIssues.map(issue => {
              const sel = selectedIssue && selectedIssue.id === issue.id;
              const stateVariant = { started: 'cyan', completed: 'green' }[issue.statusType] || 'muted';
              return (
                <div key={issue.id} onClick={() => setSelectedIssue(issue)} style={{
                  padding: '13px 15px', borderRadius: 10, cursor: 'pointer', transition: 'all 130ms',
                  background: sel ? 'rgba(45,217,240,0.07)' : 'var(--bg-card)',
                  border: '1px solid ' + (sel ? 'rgba(45,217,240,0.5)' : 'var(--border)'),
                  borderLeft: '3px solid ' + (sel ? 'var(--cyan)' : 'var(--border-strong)'),
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <span style={{ color: sel ? 'var(--cyan)' : 'var(--text-3)', fontSize: 14, flexShrink: 0 }}>{sel ? '◉' : '○'}</span>
                      <span className="mono" style={{ fontSize: 11, color: '#A78BFA', flexShrink: 0 }}>{issue.id}</span>
                      <span style={{ fontSize: 13, color: 'var(--text-0)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{issue.title}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                      {(issue.tests || 0) > 0 && (
                        <span style={{ fontSize: 10, padding: '2px 6px', background: 'rgba(74,222,128,0.12)', color: '#4ADE80', border: '1px solid rgba(74,222,128,0.3)', borderRadius: 4, fontWeight: 700 }}>
                          {issue.tests} tests
                        </span>
                      )}
                      <StatusPill variant={stateVariant}>{issue.status}</StatusPill>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selectedIssue && (selectedIssue.tests || 0) > 0 && (
        <div style={{ padding: '10px 14px', background: 'rgba(74,222,128,0.06)', border: '1px solid rgba(74,222,128,0.2)', borderRadius: 8, fontSize: 12, color: '#4ADE80', display: 'flex', alignItems: 'center', gap: 8 }}>
          <I.CheckCircle s={14} filled />
          <span><strong>{selectedIssue.id}</strong> ya tiene <strong>{selectedIssue.tests} caso{selectedIssue.tests !== 1 ? 's' : ''} de prueba</strong>. Se crearán tests adicionales específicos para este bug.</span>
        </div>
      )}

      {error && (
        <div style={{ padding: '11px 14px', borderRadius: 8, background: 'rgba(239,68,68,0.10)', border: '1px solid rgba(239,68,68,0.25)', color: '#F87171', fontSize: 13 }}>{error}</div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
        <button onClick={() => setWizardStep(1)} style={{ background: 'transparent', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-1)', padding: '10px 16px', cursor: 'pointer', fontSize: 13, fontFamily: 'inherit' }}>← Volver</button>
        <button onClick={handleCreate} disabled={!selectedIssue} style={{
          background: selectedIssue ? 'linear-gradient(135deg, #2DD9F0 0%, #8B5CF6 100%)' : 'rgba(139,92,246,0.3)',
          border: 'none', borderRadius: 8,
          color: selectedIssue ? '#0A1220' : 'rgba(10,18,32,0.5)',
          padding: '10px 20px', fontWeight: 700, cursor: selectedIssue ? 'pointer' : 'not-allowed',
          fontSize: 13, fontFamily: 'inherit',
        }}>
          {selectedIssue ? 'Crear bug en ' + selectedIssue.id + ' →' : 'Selecciona un issue'}
        </button>
      </div>
    </div>
  </>);

  // ── STEP 3: Progress / Done ──────────────────────────────────────
  const currentIdx = PROGRESS_ORDER.indexOf(progressStep);
  return modalShell(480, <>
    {modalHeader(
      progressStep === 'done' ? '✅ Bug Creado' : '⚙️ Procesando…',
      selectedIssue ? 'Sub-issue en ' + selectedIssue.id + (bugType ? ' · ' + (BUG_TYPES.find(t => t.id === bugType) || {}).label : '') : '',
      false
    )}
    <div style={{ padding: '26px 24px', display: 'grid', gap: 14 }}>
      {PROGRESS_STEPS.map((ps, idx) => {
        const isDone = progressStep === 'done' || currentIdx > idx;
        const isActive = !isDone && PROGRESS_ORDER[currentIdx] === ps.key;
        return (
          <div key={ps.key} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{
              width: 28, height: 28, borderRadius: 999, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700,
              background: isDone ? 'rgba(34,197,94,0.14)' : isActive ? 'rgba(45,217,240,0.14)' : 'var(--bg-card)',
              border: '1px solid ' + (isDone ? 'rgba(34,197,94,0.4)' : isActive ? 'rgba(45,217,240,0.4)' : 'var(--border)'),
              color: isDone ? '#4ADE80' : isActive ? 'var(--cyan)' : 'var(--text-3)',
              animation: isActive ? 'pulse 1.2s ease-in-out infinite' : 'none',
            }}>
              {isDone ? '✓' : isActive ? '…' : String(idx + 1)}
            </div>
            <span style={{ fontSize: 13, color: isDone ? 'var(--text-1)' : isActive ? 'var(--text-0)' : 'var(--text-3)', fontWeight: isActive ? 600 : 400 }}>
              {ps.label}
            </span>
          </div>
        );
      })}

      {progressStep === 'done' && (
        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={onClose} style={{ background: 'linear-gradient(135deg, #2DD9F0 0%, #8B5CF6 100%)', border: 'none', borderRadius: 8, color: '#0A1220', padding: '10px 22px', fontWeight: 700, cursor: 'pointer', fontSize: 13, fontFamily: 'inherit' }}>
            Cerrar
          </button>
        </div>
      )}
    </div>
  </>);
}

function FilterDropdown({ label }) {
  return (
    <button style={{
      height: 38, padding: '0 14px', background: 'var(--bg-input)', border: '1px solid var(--border)',
      borderRadius: 8, color: 'var(--text-1)', fontSize: 13, cursor: 'pointer',
      display: 'inline-flex', alignItems: 'center', gap: 8, fontFamily: 'inherit',
    }}>
      {label} <I.ChevronDown s={12} />
    </button>
  );
}

function IssueRow({ issue, onClick, isLast }) {
  const [hover, setHover] = useState(false);
  const typeVariant = { started: 'cyan', completed: 'green', unstarted: 'muted', backlog: 'muted', cancelled: 'muted', canceled: 'muted' };
  const statusVariant = typeVariant[issue.statusType] || 'muted';
  const priorityColors = { 1: '#F87171', 2: '#FB923C', 3: '#60A5FA', 4: '#94A3B8', 0: '#64748B' };
  const priorityColor = priorityColors[issue.priorityLevel] || '#94A3B8';

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'grid', gridTemplateColumns: '110px 1fr 130px 120px 120px',
        alignItems: 'center', padding: '14px 18px',
        borderBottom: isLast ? 'none' : '1px solid var(--border)',
        cursor: 'pointer',
        background: hover ? 'rgba(45,217,240,0.04)' : 'transparent',
        transition: 'background 120ms',
      }}
    >
      <div className="mono" style={{ fontSize: 12, color: '#A78BFA', letterSpacing: 0.5 }}>{issue.id}</div>
      <div style={{ fontSize: 14, color: 'var(--text-0)' }}>{issue.title}</div>
      <div><StatusPill variant={statusVariant}>{issue.status}</StatusPill></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-1)' }}>
        <span style={{ width: 6, height: 6, borderRadius: 999, background: priorityColor, display: 'inline-block' }} />
        {issue.priority}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-1)' }}>
        <span style={{
          width: 24, height: 24, borderRadius: 999, background: 'var(--bg-input)',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12,
          border: '1px solid var(--border)',
        }}>{issue.assigneeEmoji}</span>
        {issue.assignee}
      </div>
    </div>
  );
}

function Pagination() {
  const [page, setPage] = useState(1);
  const btn = (n, label) => (
    <button
      key={String(n) + label}
      onClick={() => typeof n === 'number' && setPage(n)}
      style={{
        width: 28, height: 28, borderRadius: 6,
        background: page === n ? 'var(--cyan)' : 'var(--bg-input)',
        color: page === n ? '#0A1220' : 'var(--text-1)',
        border: '1px solid var(--border)', cursor: 'pointer', fontWeight: 600, fontSize: 12,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'inherit',
      }}
    >{label || n}</button>
  );
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      {btn('prev', <I.ChevronLeft />)}
      {btn(1)}{btn(2)}{btn(3)}
      {btn('next', <I.ChevronRight />)}
    </div>
  );
}

// =================== V3: Issue Detail ===================

function IssueDetail({ linearIssue, loading, onBack, onOpenGenerator }) {
  if (loading && !linearIssue) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, background: 'var(--bg-0)' }}>
        <header style={{ height: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 28px', borderBottom: '1px solid var(--border)', background: 'var(--bg-1)', flexShrink: 0 }}>
          <button onClick={onBack} style={{ background: 'transparent', border: 'none', color: 'var(--text-1)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, padding: 0 }}>
            <I.ArrowLeft s={16} /> ← Lista de issues
          </button>
        </header>
        <LoadingSpinner label="Cargando issue desde Linear..." />
      </div>
    );
  }

  const d = linearIssue ? mapLinearToDetail(linearIssue) : window.ISSUE_DETAIL;
  return (
    <div data-screen-label="03 Issue Detail" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, animation: 'fade-in 200ms ease', background: 'var(--bg-0)' }}>
      <header style={{
        height: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 28px', borderBottom: '1px solid var(--border)', background: 'var(--bg-1)', flexShrink: 0,
      }}>
        <button onClick={onBack} style={{
          background: 'transparent', border: 'none', color: 'var(--text-1)', cursor: 'pointer',
          display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 14, padding: 0,
        }}>
          <I.ArrowLeft s={16} /> ← Lista de issues
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--cyan)', fontWeight: 600 }}>
            <I.Logo s={22} /> QA Copilot
          </div>
          <span style={{
            padding: '4px 12px', border: '1px solid var(--cyan-border)', borderRadius: 6,
            color: 'var(--cyan)', fontSize: 11, fontWeight: 700, letterSpacing: 1,
          }}>BEECKER</span>
        </div>
      </header>

      <main style={{ flex: 1, overflowY: 'auto', padding: '32px 56px' }}>
        <div className="mono" style={{ color: 'var(--text-3)', fontSize: 13, marginBottom: 6 }}># {d.id}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 24, marginBottom: 26 }}>
          <h1 style={{ fontSize: 30, fontWeight: 700, margin: 0, letterSpacing: -0.5, lineHeight: 1.25 }}>
            {d.feature ? d.feature + ' – ' : ''}{d.title}
          </h1>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
            <BadgePill color={d.statusColor || 'cyan'}><span style={{ width: 7, height: 7, borderRadius: 999, background: 'currentColor', display: 'inline-block' }} /> {d.status}</BadgePill>
            <BadgePill color={d.priorityColor || 'red'}><span style={{ width: 7, height: 7, borderRadius: 999, background: 'currentColor', display: 'inline-block' }} /> {d.priority}</BadgePill>
          </div>
        </div>

        {/* Description card */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 10, padding: 22, marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, color: 'var(--text-1)' }}>
            <I.Doc s={18} />
            <span style={{ fontWeight: 600, fontSize: 15 }}>Description</span>
          </div>
          <p style={{ color: 'var(--text-1)', fontSize: 13.5, lineHeight: 1.6, margin: 0, whiteSpace: 'pre-wrap' }}>{d.description || '—'}</p>
        </div>

        {/* Test cases */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 style={{ fontSize: 22, fontWeight: 700, margin: 0, letterSpacing: -0.3 }}>Sub-issues</h2>
            <span style={{
              padding: '4px 10px', background: 'var(--purple-soft)', color: '#C4B5FD',
              fontSize: 11, fontWeight: 700, letterSpacing: 1, borderRadius: 6, fontFamily: 'JetBrains Mono, monospace',
            }}>{d.testCases.filter(tc => tc.isTest).length} tests · {d.testCases.length} total</span>
          </div>
          <GradientButton onClick={onOpenGenerator}>
            <I.Sparkles s={14} /> Generar casos de prueba con IA
          </GradientButton>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {d.testCases.length === 0 ? (
            <div style={{
              background: 'var(--bg-card)', border: '1px dashed var(--border-strong)',
              borderRadius: 10, padding: '40px 24px', textAlign: 'center',
            }}>
              <div style={{ fontSize: 28, marginBottom: 10 }}>🧪</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-1)', marginBottom: 6 }}>Sin sub-issues aún</div>
              <div style={{ fontSize: 13, color: 'var(--text-3)' }}>Genera casos de prueba con IA para este issue.</div>
            </div>
          ) : (
            d.testCases.map(tc => <TestCaseCard key={tc.id} tc={tc} />)
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function BadgePill({ color, children }) {
  const map = {
    cyan:   { bg: 'rgba(45,217,240,0.08)',  color: 'var(--cyan)',   border: 'rgba(45,217,240,0.4)'  },
    red:    { bg: 'rgba(239,68,68,0.08)',   color: '#F87171',       border: 'rgba(239,68,68,0.4)'   },
    green:  { bg: 'rgba(74,222,128,0.08)',  color: '#4ADE80',       border: 'rgba(74,222,128,0.4)'  },
    amber:  { bg: 'rgba(251,191,36,0.08)',  color: '#FBBF24',       border: 'rgba(251,191,36,0.4)'  },
    muted:  { bg: 'rgba(255,255,255,0.04)', color: 'var(--text-2)', border: 'var(--border-strong)'  },
    purple: { bg: 'rgba(139,92,246,0.08)',  color: '#A78BFA',       border: 'rgba(139,92,246,0.4)'  },
  };
  const s = map[color] || map.cyan;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 500,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
    }}>{children}</span>
  );
}

function CaseTypeBadge({ type }) {
  const map = {
    happy_path:     { label: 'HAPPY PATH',     bg: 'rgba(74,222,128,0.10)',  color: '#4ADE80', border: 'rgba(74,222,128,0.35)' },
    edge_case:      { label: 'EDGE CASE',      bg: 'rgba(251,191,36,0.10)',  color: '#FBBF24', border: 'rgba(251,191,36,0.35)' },
    error_handling: { label: 'ERROR HANDLING', bg: 'rgba(248,113,113,0.10)', color: '#F87171', border: 'rgba(248,113,113,0.35)' },
  };
  const s = map[type];
  if (!s) return null;
  return (
    <span style={{
      flexShrink: 0, padding: '2px 7px',
      background: s.bg, color: s.color, border: '1px solid ' + s.border,
      borderRadius: 4, fontSize: 10, fontWeight: 700, letterSpacing: 0.5,
    }}>{s.label}</span>
  );
}

function GradientButton({ children, onClick, disabled }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        background: 'linear-gradient(135deg, #2DD9F0 0%, #8B5CF6 100%)',
        color: '#0A1220', border: 'none', padding: '10px 18px',
        borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
        display: 'inline-flex', alignItems: 'center', gap: 8,
        boxShadow: hover ? '0 8px 24px rgba(139,92,246,0.4), 0 0 0 1px rgba(255,255,255,0.1) inset' : '0 4px 12px rgba(139,92,246,0.25)',
        transform: hover ? 'translateY(-1px)' : 'translateY(0)',
        transition: 'all 160ms ease', fontFamily: 'inherit',
        opacity: disabled ? 0.5 : 1,
      }}
    >{children}</button>
  );
}

function TestCaseCard({ tc }) {
  const checked = tc.checked;
  const accentColor = tc.isTest ? 'var(--cyan)' : 'var(--purple)';
  const hasGWT = tc.given || tc.when || tc.then;
  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border)',
      borderLeft: checked ? '3px solid var(--green)' : `3px solid ${tc.isTest ? 'var(--cyan-border)' : 'var(--border-strong)'}`,
      borderRadius: 10,
      overflow: 'hidden',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <span style={{ color: checked ? 'var(--green)' : 'var(--text-3)', display: 'inline-flex', flexShrink: 0 }}>
            {checked ? <I.CheckCircle s={20} filled /> : <I.Circle s={20} />}
          </span>
          <span className="mono" style={{ fontSize: 12, color: 'var(--text-3)', flexShrink: 0 }}>{tc.id}</span>
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-0)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tc.title}</span>
          {tc.isTest && (
            <span style={{ flexShrink: 0, padding: '2px 7px', background: 'rgba(45,217,240,0.08)', color: 'var(--cyan)', border: '1px solid rgba(45,217,240,0.3)', borderRadius: 4, fontSize: 10, fontWeight: 700, letterSpacing: 0.5 }}>TEST</span>
          )}
          {tc.isTest && tc.caseType && <CaseTypeBadge type={tc.caseType} />}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <StatusPill variant={checked ? 'green' : 'muted'}>{tc.status}</StatusPill>
          <a href={tc._url || '#'} target="_blank" rel="noreferrer" style={{ color: 'var(--cyan)', fontSize: 13, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <I.External s={13} />
          </a>
        </div>
      </div>
      {hasGWT ? (
        <div style={{ padding: '4px 18px 16px 50px', display: 'grid', gridTemplateColumns: '90px 1fr', rowGap: 6, columnGap: 14, fontSize: 13, lineHeight: 1.5 }}>
          {tc.given && <><div style={{ color: accentColor, fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>DADO QUE</div><div style={{ color: 'var(--text-1)' }}>{tc.given}</div></>}
          {tc.when  && <><div style={{ color: accentColor, fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>CUANDO</div><div style={{ color: 'var(--text-1)' }}>{tc.when}</div></>}
          {tc.then  && <><div style={{ color: accentColor, fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>ENTONCES</div><div style={{ color: 'var(--text-1)' }}>{tc.then}</div></>}
        </div>
      ) : tc._description ? (
        <div style={{ padding: '0 18px 14px 50px', fontSize: 13, color: 'var(--text-2)', lineHeight: 1.55 }}>{tc._description}</div>
      ) : null}
    </div>
  );
}

Object.assign(window, {
  ProjectSelector, IssuesList, IssueDetail,
  AppShellTopbar, Sidebar, Footer, StatusPill, BadgePill, GradientButton,
});
