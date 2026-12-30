import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { serveWebApp } from './web-app';

describe('serveWebApp', () => {
  let app: NestExpressApplication;
  let folder: string;

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), 'web-app-'));
    mkdirSync(join(folder, 'assets'));
    writeFileSync(join(folder, 'index.html'), '<p>app</p>');
    writeFileSync(join(folder, 'assets/index-abc123.js'), 'run()');

    const module = await Test.createTestingModule({}).compile();
    app = module.createNestApplication<NestExpressApplication>();
    serveWebApp(app, folder);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    rmSync(folder, { recursive: true });
  });

  const get = (path: string) => request(app.getHttpServer()).get(path);

  it('lets browsers keep built files, but not the page that names them', async () => {
    const asset = await get('/assets/index-abc123.js').expect(200);
    expect(asset.headers['cache-control']).toBe(
      'public, max-age=31536000, immutable',
    );

    const page = await get('/scenes').expect(200);
    expect(page.text).toBe('<p>app</p>');
    expect(page.headers['cache-control']).toBe('public, max-age=0');
  });

  it('does not answer for missing files or the API', async () => {
    const missing = await get('/assets/index-old.js').expect(404);
    expect(missing.headers).not.toHaveProperty('cache-control');
    await get('/api/unknown').expect(404);
  });
});
