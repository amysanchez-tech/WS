// App router con integración Linear
const { useState: useStateA, useEffect: useEffectA } = React;

const PROJECT_LINEAR_IDS = {
  glendale:     window.LINEAR_CONSTANTS ? window.LINEAR_CONSTANTS.GLENDALE_PROJECT_ID     : null,
  somar:        window.LINEAR_CONSTANTS ? window.LINEAR_CONSTANTS.SOMAR_ELSA_PROJECT_ID   : null,
  overall:      window.LINEAR_CONSTANTS ? window.LINEAR_CONSTANTS.OVERALL_PROJECT_ID      : null,
  good_funding: window.LINEAR_CONSTANTS ? window.LINEAR_CONSTANTS.GOOD_FUNDING_PROJECT_ID : null,
};

function computeCounts(issues) {
  const total = issues.length;
  const withTests = issues.filter(li => {
    const children = li.children && li.children.nodes ? li.children.nodes : [];
    return children.some(c =>
      (c.labels && c.labels.nodes && c.labels.nodes.some(l => l.name === 'WORKSHOP-TEST')) ||
      (c.title && c.title.startsWith('[TEST]'))
    );
  }).length;
  return { issues: total, tests: withTests, coverage: total > 0 ? Math.round((withTests / total) * 100) : 0 };
}

const STATE_KEY = 'qa_copilot_nav';

function Toast({ msg, onHide }) {
  React.useEffect(() => {
    if (!msg) return;
    const timer = setTimeout(onHide, 3500);
    return () => clearTimeout(timer);
  }, [msg, onHide]);

  if (!msg) return null;

  return (
    <div style={{
      position: 'fixed',
      bottom: 24,
      right: 24,
      zIndex: 999,
      padding: '14px 18px',
      background: 'rgba(9, 15, 32, 0.95)',
      border: '1px solid rgba(255,255,255,0.08)',
      borderRadius: 18,
      color: '#E6ECF6',
      boxShadow: '0 18px 50px rgba(0,0,0,0.14)',
      maxWidth: 340,
      fontSize: 13,
      lineHeight: 1.5,
    }}>
      {msg}
    </div>
  );
}

function App() {
  const [view, setView] = useStateA('projects');
  const [projectId, setProjectId] = useStateA(null);
  const [modalOpen, setModalOpen] = useStateA(false);

  // Counts e info real de los proyectos (para las tarjetas)
  const [projectCounts, setProjectCounts] = useStateA({});
  const [projectMeta, setProjectMeta]     = useStateA({});

  // Estado Linear para lista e issue detalle
  const [linearIssues, setLinearIssues]     = useStateA(null);
  const [linearIssue, setLinearIssue]       = useStateA(null);
  const [selectedLinearId, setSelectedLinearId] = useStateA(null);
  const [loadingIssues, setLoadingIssues]   = useStateA(false);
  const [loadingIssue, setLoadingIssue]     = useStateA(false);
  const [toastMsg, setToastMsg]             = useStateA('');

  // Al montar: carga counts + metadata + restaura navegación guardada
  useEffectA(() => {
    if (!window.LinearAPI) return;

    // Metadata y counts de todos los proyectos
    Object.entries(PROJECT_LINEAR_IDS).forEach(([pid, linearId]) => {
      if (!linearId) return;
      window.LinearAPI.fetchProjectIssues(linearId)
        .then(issues => setProjectCounts(prev => ({ ...prev, [pid]: computeCounts(issues) })))
        .catch(() => {});
      window.LinearAPI.fetchProject(linearId)
        .then(project => setProjectMeta(prev => ({ ...prev, [pid]: project })))
        .catch(() => {});
    });

    // Auto-refresh de tarjetas de proyectos cada 30 segundos
    const refreshProjects = () => {
      Object.entries(PROJECT_LINEAR_IDS).forEach(([pid, linearId]) => {
        if (!linearId) return;
        window.LinearAPI.fetchProjectIssues(linearId)
          .then(issues => setProjectCounts(prev => ({ ...prev, [pid]: computeCounts(issues) })))
          .catch(() => {});
        window.LinearAPI.fetchProject(linearId)
          .then(project => setProjectMeta(prev => ({ ...prev, [pid]: project })))
          .catch(() => {});
      });
    };
    const projectRefreshId = setInterval(refreshProjects, 30 * 1000);

    // Restaurar última vista
    try {
      const saved = JSON.parse(localStorage.getItem(STATE_KEY) || 'null');
      if (!saved) return;
      if (saved.view === 'issues' && saved.projectId) {
        setProjectId(saved.projectId);
        setView('issues');
        const lid = PROJECT_LINEAR_IDS[saved.projectId];
        if (lid) {
          setLoadingIssues(true);
          window.LinearAPI.fetchProjectIssues(lid)
            .then(issues => { setLinearIssues(issues); setLoadingIssues(false); })
            .catch(() => setLoadingIssues(false));
        }
      } else if (saved.view === 'detail' && saved.projectId && saved.selectedLinearId) {
        setProjectId(saved.projectId);
        setSelectedLinearId(saved.selectedLinearId);
        setView('detail');
        setLoadingIssue(true);
        window.LinearAPI.fetchIssue(saved.selectedLinearId)
          .then(issue => { setLinearIssue(issue); setLoadingIssue(false); })
          .catch(() => setLoadingIssue(false));
        // Pre-cargar issues para que el botón Atrás funcione
        const lid = PROJECT_LINEAR_IDS[saved.projectId];
        if (lid) {
          window.LinearAPI.fetchProjectIssues(lid)
            .then(issues => setLinearIssues(issues))
            .catch(() => {});
        }
      }
    } catch (_) {}

    return () => clearInterval(projectRefreshId);
  }, []);

  // Guardar navegación en localStorage al cambiar de vista
  useEffectA(() => {
    localStorage.setItem(STATE_KEY, JSON.stringify({ view, projectId, selectedLinearId }));
  }, [view, projectId, selectedLinearId]);

  const project = PROJECTS.find(p => p.id === projectId);

  function handlePickProject(id) {
    setProjectId(id);
    setLinearIssues(null);
    setView('issues');
    const linearProjectId = PROJECT_LINEAR_IDS[id];
    if (linearProjectId && window.LinearAPI) {
      setLoadingIssues(true);
      window.LinearAPI.fetchProjectIssues(linearProjectId)
        .then(issues => { setLinearIssues(issues); setLoadingIssues(false); })
        .catch(() => setLoadingIssues(false));
    }
  }

  function handleRefreshIssues() {
    const linearProjectId = projectId && PROJECT_LINEAR_IDS[projectId];
    if (!linearProjectId || !window.LinearAPI) return;
    setLoadingIssues(true);
    window.LinearAPI.fetchProjectIssues(linearProjectId)
      .then(issues => { setLinearIssues(issues); setLoadingIssues(false); })
      .catch(() => setLoadingIssues(false));
  }

  function handleRefreshIssue() {
    if (!selectedLinearId || !window.LinearAPI) return;
    window.LinearAPI.fetchIssue(selectedLinearId)
      .then(issue => setLinearIssue(issue))
      .catch(() => {});
  }

  function handlePickIssue(linearId) {
    setSelectedLinearId(linearId || null);
    setLinearIssue(null);
    setView('detail');
    if (linearId && window.LinearAPI) {
      setLoadingIssue(true);
      window.LinearAPI.fetchIssue(linearId)
        .then(issue => { setLinearIssue(issue); setLoadingIssue(false); })
        .catch(() => setLoadingIssue(false));
    }
  }

  async function handleCreateTestCases(cases, mode, existingTestIds) {
    const linearId = selectedLinearId;
    if (!linearId || !window.LinearAPI) return;
    if (mode === 'replace' && existingTestIds && existingTestIds.length > 0) {
      for (const id of existingTestIds) {
        await window.LinearAPI.archiveIssue(id).catch(() => {});
      }
    }
    const typeLabel = { happy_path: 'Happy Path', edge_case: 'Edge Case', error_handling: 'Error Handling' };
    for (const c of cases) {
      const parts = [];
      if (c.type && typeLabel[c.type]) parts.push(`**Tipo:** ${typeLabel[c.type]}`);
      parts.push(`**DADO QUE** ${c.given}`);
      parts.push(`**CUANDO** ${c.when}`);
      parts.push(`**ENTONCES** ${c.then}`);
      if (c.explanation) parts.push(`---\n**Explicación:** ${c.explanation}`);
      if (c.depends_on)  parts.push(`**Depende de:** ${c.depends_on}`);
      await window.LinearAPI.createTestCase({ parentId: linearId, title: c.title, description: parts.join('\n\n') });
    }
    const verb = mode === 'replace' ? 'reemplazado' : 'creado';
    setToastMsg(`${cases.length} caso${cases.length !== 1 ? 's' : ''} ${verb}${cases.length !== 1 ? 's' : ''} en Linear ✓`);
    try {
      const updated = await window.LinearAPI.fetchIssue(linearId);
      setLinearIssue(updated);
    } catch (_) {}
    if (projectId && PROJECT_LINEAR_IDS[projectId] && window.LinearAPI) {
      window.LinearAPI.fetchProjectIssues(PROJECT_LINEAR_IDS[projectId])
        .then(issues => setProjectCounts(prev => ({ ...prev, [projectId]: computeCounts(issues) })))
        .catch(() => {});
    }
  }

  // Nombre real del proyecto para el header de issues
  const linearProjectName = projectId && projectMeta[projectId]
    ? projectMeta[projectId].name
    : null;

  // Documentación del proyecto (PDD extraído de la descripción de Linear)
  const projectDocInfo = (() => {
    if (!projectId) return null;
    const meta = projectMeta[projectId];
    const proj = PROJECTS.find(p => p.id === projectId);
    const name = (meta && meta.name) || (proj && proj.name) || '';
    const pddMatch = meta && meta.description
      ? meta.description.match(/\[PDD\]\(<?(https?:\/\/[^\s>)]+)>?\)/i)
      : null;
    return { name: 'PDD — ' + name, url: pddMatch ? pddMatch[1] : null };
  })();

  return (
    <React.Fragment>
      {view === 'projects' && (
        <ProjectSelector
          onPickProject={handlePickProject}
          projectCounts={projectCounts}
          projectMeta={projectMeta}
        />
      )}
      {view === 'issues' && project && (
        <IssuesList
          project={project}
          linearProjectName={linearProjectName}
          linearIssues={linearIssues}
          loading={loadingIssues}
          onBack={() => setView('projects')}
          onPickIssue={handlePickIssue}
          onRefresh={handleRefreshIssues}
        />
      )}
      {view === 'detail' && (
        <IssueDetail
          linearIssue={linearIssue}
          loading={loadingIssue}
          onBack={() => setView('issues')}
          onOpenGenerator={() => setModalOpen(true)}
          onRefresh={handleRefreshIssue}
        />
      )}
      <Toast msg={toastMsg} onHide={() => setToastMsg('')} />
      {modalOpen && (
        <AIModalFlow
          onClose={() => setModalOpen(false)}
          onComplete={handleCreateTestCases}
          linearIssue={linearIssue}
          projectDoc={projectDocInfo}
        />
      )}
    </React.Fragment>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
