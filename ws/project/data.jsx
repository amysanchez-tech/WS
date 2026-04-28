// Mock data for the prototype

const PROJECTS = [
  {
    id: 'glendale',
    name: 'Glendale Parade Store',
    subtitle: 'Returns Automation',
    icon: 'store',
    iconColor: '#2DD9F0',
    iconBg: 'rgba(45, 217, 240, 0.12)',
    status: 'IN PROGRESS',
    statusVariant: 'cyan',
    agent: 'Ryan',
    agentEmoji: '🚀',
    issues: 18,
    tests: 4,
    coverage: 22,
  },
  {
    id: 'somar',
    name: 'Somar',
    subtitle: 'Inventory Tracking',
    icon: 'box',
    iconColor: '#2DD9F0',
    iconBg: 'rgba(45, 217, 240, 0.12)',
    status: 'IN PROGRESS',
    statusVariant: 'cyan',
    agent: 'Elsa',
    agentEmoji: '❄️',
    issues: 12,
    tests: 2,
    coverage: 17,
  },
  {
    id: 'overall',
    name: 'Overall',
    subtitle: 'Global Sync',
    icon: 'globe',
    iconColor: '#EF4444',
    iconBg: 'rgba(239, 68, 68, 0.12)',
    status: 'NOT STARTED',
    statusVariant: 'muted',
    agent: 'Lucas',
    agentEmoji: '⚡',
    issues: 10,
    tests: 0,
    coverage: 0,
  },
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
    issues: 0,
    tests: 0,
    coverage: 0,
  },
];

const ISSUES = [
  { id: 'SAAS-1338', title: 'Daily Return Table Processing Optimization', status: 'IN PROGRESS', priority: 'Urgent', assignee: 'Ryan', assigneeEmoji: '🚀', tests: 3, testsState: 'ok' },
  { id: 'SAAS-1339', title: 'API Integration for Warehouse Metadata Sync', status: 'OPEN', priority: 'High', assignee: 'Elsa', assigneeEmoji: '❄️', tests: 0, testsState: 'warn' },
  { id: 'SAAS-1340', title: 'Frontend Validation for Refund Requests', status: 'COMPLETED', priority: 'Medium', assignee: 'Marco', assigneeEmoji: '🎯', tests: 1, testsState: 'ok' },
  { id: 'SAAS-1341', title: 'Logistics Hub Webhook Refactor', status: 'IN PROGRESS', priority: 'Urgent', assignee: 'Ryan', assigneeEmoji: '🚀', tests: 0, testsState: 'warn' },
  { id: 'SAAS-1342', title: 'PDF Invoice Generator Bug in Edge cases', status: 'OPEN', priority: 'High', assignee: 'Ana', assigneeEmoji: '🌸', tests: 0, testsState: 'warn' },
  { id: 'SAAS-1343', title: 'Unit Test Suite for Auth Middleware', status: 'COMPLETED', priority: 'Low', assignee: 'Elsa', assigneeEmoji: '❄️', tests: 5, testsState: 'ok' },
];

const ISSUE_DETAIL = {
  id: 'SAAS-1338',
  feature: 'F1',
  title: 'Daily Return Table Intake & Status Segmentation',
  status: 'In Progress',
  priority: 'Urgente',
  description: 'This feature implements the intake process for daily return tables. It requires robust segmentation logic based on the status field received from the upstream ERP system.',
  query: 'SELECT status, count(*) FROM daily_returns GROUP BY status;',
  testCases: [
    {
      id: 'TC-682',
      title: 'Validación de Carga Exitosa',
      status: 'PENDING',
      checked: true,
      given: "Un payload JSON válido con status 'A1' es enviado.",
      when: 'El proceso de intake es ejecutado por el worker.',
      then: "El registro se crea con status 'Processing' en la DB.",
    },
    {
      id: 'TC-683',
      title: 'Manejo de Errores: Status Inválido',
      status: 'PENDING',
      checked: false,
      given: "Un payload con un código de status no mapeado ('Z99').",
      when: 'Se intenta procesar la transacción.',
      then: 'Se debe arrojar una excepción y registrar en log_errors.',
    },
  ],
};

const GEN_CASES = [
  {
    id: 'TC-01',
    title: 'Ingesta exitosa — monto bajo umbral',
    given: 'return status Pending',
    when: 'agente ejecuta',
    then: 'status Approved if < $150',
  },
  {
    id: 'TC-02',
    title: 'Monto sobre umbral → Needs Attention',
    given: 'return amount > $150',
    when: 'agente evalúa la regla',
    then: 'status pasa a Needs Attention',
  },
  {
    id: 'TC-03',
    title: 'Campo inválido → Needs Attention + notificación',
    given: 'payload con campo faltante o malformado',
    when: 'el validador procesa el registro',
    then: 'status Needs Attention y se envía notificación',
  },
];

window.PROJECTS = PROJECTS;
window.ISSUES = ISSUES;
window.ISSUE_DETAIL = ISSUE_DETAIL;
window.GEN_CASES = GEN_CASES;
