// Linear integration — constantes e IDs del workspace Beecker
window.LINEAR_CONSTANTS = {
  TEAM_ID:                    'cb8cb1c1-c5ee-47dc-b307-56dcd2748fdb',
  GLENDALE_PROJECT_ID:        '57158f12-3595-430b-a733-4f8ee7dce8a6',
  SOMAR_ELSA_PROJECT_ID:      '54683855-72ef-4675-a241-fc5188b3eb74',
  OVERALL_PROJECT_ID:         '4c92251c-5ceb-46ae-89fa-0d885658b92e',
  GOOD_FUNDING_PROJECT_ID:    'cbd9d64c-8b1e-4ebb-be72-a8b71dc50b18',
  WORKSHOP_TEST_LABEL_ID:     'c9cf170c-3c4f-49d4-a711-2c174d254ecd',
  TODO_STATUS_ID:             'bd9aae22-0595-4c2f-ac1e-f884b0c7cea5',
};

async function _gql(query, variables) {
  const res = await fetch('/api/linear', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const json = await res.json();
  if (json.errors && json.errors.length) throw new Error(json.errors[0].message);
  return json.data;
}

window.LinearAPI = {
  // Obtiene todos los issues de un proyecto (igual que Linear los cuenta)
  async fetchProjectIssues(projectId) {
    const data = await _gql(`
      query ProjectIssues($pid: ID) {
        issues(
          filter: { project: { id: { eq: $pid } } }
          first: 100
          orderBy: updatedAt
        ) {
          nodes {
            id identifier title url priority
            state { name type }
            assignee { name displayName }
            labels { nodes { id name } }
            children {
              nodes {
                id identifier title url
                state { name type }
                labels { nodes { id name } }
              }
            }
          }
        }
      }
    `, { pid: projectId });
    return data.issues.nodes || [];
  },

  // Obtiene metadata de un proyecto (status, lead, description)
  async fetchProject(projectId) {
    const data = await _gql(`
      query Project($id: String!) {
        project(id: $id) {
          id name description
          status { name type }
          lead { name displayName }
        }
      }
    `, { id: projectId });
    return data.project;
  },

  // Obtiene un issue específico con sus sub-issues
  async fetchIssue(issueId) {
    const data = await _gql(`
      query Issue($id: String!) {
        issue(id: $id) {
          id identifier title description url priority
          state { name type }
          children {
            nodes {
              id identifier title description url
              state { name type }
              labels { nodes { id name } }
            }
          }
        }
      }
    `, { id: issueId });
    return data.issue;
  },

  // Archiva un issue (usado en modo replace para eliminar tests anteriores)
  async archiveIssue(issueId) {
    const data = await _gql(`
      mutation Archive($id: String!) {
        issueArchive(id: $id) { success }
      }
    `, { id: issueId });
    return data.issueArchive;
  },

  // Crea un sub-issue de tipo test con label WORKSHOP-TEST
  async createTestCase({ parentId, title, description }) {
    const C = window.LINEAR_CONSTANTS;
    const data = await _gql(`
      mutation Create($input: IssueCreateInput!) {
        issueCreate(input: $input) {
          success
          issue { id identifier url title }
        }
      }
    `, {
      input: {
        teamId:    C.TEAM_ID,
        parentId,
        title:     '[TEST] ' + title,
        description,
        labelIds:  [C.WORKSHOP_TEST_LABEL_ID],
        stateId:   C.TODO_STATUS_ID,
      },
    });
    return data.issueCreate;
  },

  // Crea un sub-issue asociado al issue padre sin etiqueta de test.
  async createChildIssue({ parentId, title, description }) {
    const C = window.LINEAR_CONSTANTS;
    const data = await _gql(`
      mutation Create($input: IssueCreateInput!) {
        issueCreate(input: $input) {
          success
          issue { id identifier url title }
        }
      }
    `, {
      input: {
        teamId:    C.TEAM_ID,
        parentId,
        title,
        description,
        stateId:   C.TODO_STATUS_ID,
      },
    });
    return data.issueCreate;
  },
};
