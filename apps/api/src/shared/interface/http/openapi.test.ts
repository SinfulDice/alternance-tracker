import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeDatabase, registerUser, resetDatabase } from '../../../../test/helpers.js';
import { buildApp } from '../../../app.js';

/** The API documentation (SPEC section 18, R330-R333). */

type Operation = {
  tags?: string[];
  summary?: string;
  security?: unknown[];
  requestBody?: { content: Record<string, { schema: JsonSchema }> };
  parameters?: Array<{ in: string; name: string; required?: boolean }>;
  responses: Record<string, { content?: Record<string, { schema: JsonSchema }> }>;
};
type JsonSchema = {
  properties?: Record<string, JsonSchema>;
  required?: string[];
  enum?: unknown[];
};
type OpenApi = { openapi: string; paths: Record<string, Record<string, Operation>> };

let app: FastifyInstance;
/** Every route the app really has, collected from Fastify itself. */
const routes: Array<{ method: string; url: string }> = [];
let spec: OpenApi;

beforeAll(async () => {
  app = buildApp();
  // Routes are added when the app starts, so this hook sees all of them.
  app.addHook('onRoute', (route) => {
    for (const method of [route.method].flat()) {
      if (method === 'HEAD' || route.url.startsWith('/api/v1/docs')) continue;
      routes.push({ method: method.toLowerCase(), url: route.url });
    }
  });
  await app.ready();
  spec = (await app.inject({ method: 'GET', url: '/api/v1/docs/json' })).json();
});
afterAll(async () => {
  await app.close();
  await closeDatabase();
});

/** `/api/v1/offers/:id` → `/api/v1/offers/{id}`, as OpenAPI writes it. */
const toOpenApiPath = (url: string) => url.replace(/:(\w+)/g, '{$1}').replace(/(.)\/$/, '$1');
const operation = (method: string, path: string) => spec.paths[path]?.[method];
const PUBLIC = ['/api/v1/health', '/api/v1/auth/'];

describe('OpenAPI (SPEC section 18)', () => {
  it('R330: GET /docs/json is public and gives an OpenAPI 3.1 document', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/docs/json' });
    expect(response.statusCode).toBe(200);
    expect(spec.openapi).toMatch(/^3\.1/);
  });

  it('R330: every route of the API is documented, with a tag, a summary and its answers', () => {
    expect(routes.length).toBeGreaterThan(30);
    for (const { method, url } of routes) {
      const op = operation(method, toOpenApiPath(url));
      expect(op, `${method} ${url}`).toBeDefined();
      expect(op!.tags?.length, `${method} ${url}`).toBe(1);
      expect(op!.summary, `${method} ${url}`).toBeTruthy();
      expect(Object.keys(op!.responses).length, `${method} ${url}`).toBeGreaterThan(0);
    }
  });

  it('R331: GET /docs is public and shows Swagger UI', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/v1/docs/' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/text\/html/);
    expect(response.body).toContain('swagger');
  });

  it('R332: protected routes declare the bearer security, public ones do not', () => {
    for (const { method, url } of routes) {
      const op = operation(method, toOpenApiPath(url))!;
      const isPublic = PUBLIC.some((prefix) => url.startsWith(prefix));
      expect(op.security?.length ?? 0, `${method} ${url}`).toBe(isPublic ? 0 : 1);
      if (!isPublic) expect(op.responses['401'], `${method} ${url}`).toBeDefined();
    }
  });

  it('R332: the body comes from the Zod schema of the use case', () => {
    const body = operation('post', '/api/v1/applications')!.requestBody!.content[
      'application/json'
    ]!.schema;
    expect(body.required).toEqual(['companyId']);
    expect(Object.keys(body.properties!)).toEqual(
      expect.arrayContaining(['companyId', 'offerId', 'contactId', 'channel', 'notes']),
    );
    const status = operation('post', '/api/v1/applications/{id}/status')!.requestBody!.content[
      'application/json'
    ]!.schema;
    expect(status.properties!.status!.enum).toContain('no_response');
    const query = operation('get', '/api/v1/offers')!.parameters!.map((p) => `${p.in}:${p.name}`);
    expect(query).toEqual(
      expect.arrayContaining(['query:page', 'query:companyId', 'query:closed']),
    );
  });

  it('R332: answers are wrapped in { data, meta }, errors follow { code, message }', () => {
    const op = operation('get', '/api/v1/applications/{id}')!;
    const ok = op.responses['200']!.content!['application/json']!.schema;
    expect(ok.required).toEqual(['data', 'meta']);
    expect(ok.properties!.data!.required).toContain('status');
    const notFound = op.responses['404']!.content!['application/json']!.schema;
    expect(notFound.required).toEqual(['code', 'message']);
  });

  it('R333: the schemas only document: validation errors and answers are unchanged', async () => {
    await resetDatabase();
    const me = await registerUser(app);
    const call = (payload: object) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/companies',
        payload,
        headers: me.authHeader,
      });

    const invalid = await call({ name: '', extra: 1 });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toMatchObject({
      code: 'VALIDATION_ERROR',
      fields: { name: expect.any(Array), extra: ['unknown_field'] },
    });
    const created = await call({ name: 'Acme' });
    expect(created.statusCode).toBe(201);
    expect(Object.keys(created.json().data)).not.toContain('userId');
  });
});
