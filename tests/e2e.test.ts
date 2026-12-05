import assert from 'node:assert/strict';
import express from 'express';
import { createApiRouter } from '../server/routes.ts';
import '../server/db.ts';

async function runTests() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));
  app.use('/api', createApiRouter());

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind test server');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Health & OpenAPI
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as any;
    assert.equal(health.status, 'ok');
    assert.ok(health.totalRecords >= 80, `Expected >=80 records, got ${health.totalRecords}`);

    const openapiRes = await fetch(`${baseUrl}/api/openapi.json`);
    assert.equal(openapiRes.status, 200);
    const openapi = (await openapiRes.json()) as any;
    assert.equal(openapi.openapi, '3.0.3');

    // 2. Unauthenticated access rejected
    const unauthRes = await fetch(`${baseUrl}/api/dashboard`);
    assert.equal(unauthRes.status, 401);

    // 3. Login as Demo Admin (Elena Vance)
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'elena.vance@nexora.io', password: 'EchoAdmin2026!' }),
    });
    assert.equal(loginRes.status, 200);
    const loginData = (await loginRes.json()) as any;
    assert.ok(loginData.token);
    const token = loginData.token as string;
    const authHeaders = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    // 4. Dashboard metrics verification
    const dashRes = await fetch(`${baseUrl}/api/dashboard`, { headers: authHeaders });
    assert.equal(dashRes.status, 200);
    const dash = (await dashRes.json()) as any;
    assert.ok(dash.metrics.totalRecords >= 80);
    assert.equal(dash.metrics.activeProjects, 5);
    assert.equal(dash.metrics.decisionsPreserved, 10);
    assert.ok(dash.metrics.connectedRelationships >= 190);

    // 5. Hybrid, Semantic, and Keyword Search for Project Alpha MySQL -> MongoDB migration
    const searchRes = await fetch(
      `${baseUrl}/api/records?q=${encodeURIComponent('Why did Project Alpha migrate from MySQL to MongoDB')}&mode=hybrid`,
      { headers: authHeaders }
    );
    assert.equal(searchRes.status, 200);
    const searchData = (await searchRes.json()) as any;
    assert.ok(searchData.results.length > 0);
    const topIds = searchData.results.slice(0, 6).map((r: any) => r.record.id);
    assert.ok(
      topIds.includes('REC-066') || topIds.includes('REC-031') || topIds.includes('REC-076'),
      `Expected Alpha migration records in top results, got ${topIds.join(', ')}`
    );

    // 6. Record detail & relationships
    const recRes = await fetch(`${baseUrl}/api/records/REC-066`, { headers: authHeaders });
    assert.equal(recRes.status, 200);
    const recData = (await recRes.json()) as any;
    assert.equal(recData.record.id, 'REC-066');
    assert.ok(recData.relationships.length > 0);
    assert.ok(recData.decision);

    // 7. Knowledge Graph dynamic generation & focus lineage
    const graphRes = await fetch(`${baseUrl}/api/graph?project_id=proj-alpha&focus_id=REC-066`, {
      headers: authHeaders,
    });
    assert.equal(graphRes.status, 200);
    const graphData = (await graphRes.json()) as any;
    assert.ok(graphData.nodes.length >= 5);
    assert.ok(graphData.edges.length >= 4);

    // 8. Decision Intelligence
    const decRes = await fetch(`${baseUrl}/api/decisions`, { headers: authHeaders });
    assert.equal(decRes.status, 200);
    const decData = (await decRes.json()) as any;
    assert.equal(decData.decisions.length, 10);
    assert.ok(decData.decisions[0].source_chain.length > 0);

    // 9. Cross-Project Discovery
    const discRes = await fetch(`${baseUrl}/api/discovery`, { headers: authHeaders });
    assert.equal(discRes.status, 200);
    const discData = (await discRes.json()) as any;
    assert.ok(discData.discoveries.length > 0);

    // 10. Project Workspace & Timeline
    const projRes = await fetch(`${baseUrl}/api/projects/proj-alpha`, { headers: authHeaders });
    assert.equal(projRes.status, 200);
    const projData = (await projRes.json()) as any;
    assert.equal(projData.project.name, 'Project Alpha');
    assert.ok(projData.timeline.length >= 10);

    // 11. Document Upload Ingestion + Duplicate Protection + Immediate Searchability
    const formData = new FormData();
    const uniqueText = `Project Echo Automated Test Incident Report ${Date.now()}: Resolved Redis cluster failover latency spike by tuning cluster-node-timeout.`;
    formData.append('files', new Blob([uniqueText], { type: 'text/plain' }), 'test_failover_note.txt');
    formData.append('project_id', 'proj-beta');
    formData.append('source_type', 'problem_solution');

    const uploadRes = await fetch(`${baseUrl}/api/ingest/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    assert.equal(uploadRes.status, 200);
    const uploadData = (await uploadRes.json()) as any;
    assert.equal(uploadData.results[0].status, 'indexed');
    const newRecordId = uploadData.results[0].record_id;

    // Duplicate upload check
    const dupForm = new FormData();
    dupForm.append('files', new Blob([uniqueText], { type: 'text/plain' }), 'test_failover_note.txt');
    dupForm.append('project_id', 'proj-beta');
    const dupRes = await fetch(`${baseUrl}/api/ingest/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: dupForm,
    });
    const dupData = (await dupRes.json()) as any;
    assert.equal(dupData.results[0].status, 'duplicate');

    // Verify immediate searchability of newly uploaded document
    const newSearchRes = await fetch(
      `${baseUrl}/api/records?q=${encodeURIComponent('cluster-node-timeout failover')}&mode=hybrid`,
      { headers: authHeaders }
    );
    const newSearchData = (await newSearchRes.json()) as any;
    assert.ok(
      newSearchData.results.some((r: any) => r.record.id === newRecordId),
      'Newly uploaded document must be immediately searchable'
    );

    // 12. Organization Isolation Test: Register a separate organization and confirm 0 records leak
    const regEmail = `isolated-${Date.now()}@vanguard.test`;
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Isolated Tester',
        email: regEmail,
        password: 'TestPassword123!',
        orgMode: 'create',
        newOrgName: 'Vanguard Isolated Org',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = (await regRes.json()) as any;
    const isoDashRes = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    const isoDash = (await isoDashRes.json()) as any;
    assert.equal(isoDash.metrics.totalRecords, 0, 'New organization must see 0 Nexora records');

    // Clean up test-created user/org/record so demo DB remains pristine 80 records
    const reseedRes = await fetch(`${baseUrl}/api/admin/reseed`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(reseedRes.status, 200);

    console.log('ALL PROJECT ECHO E2E TESTS PASSED SUCCESSFULLY!');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error('E2E Test Failed:', err);
  process.exit(1);
});
