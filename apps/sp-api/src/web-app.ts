import { extname, join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Request, Response } from 'express';

/** Serves the built web app, with index.html for every page address. */
export function serveWebApp(app: NestExpressApplication, folder: string): void {
  // The build puts a hash of the content in these names, so a file never changes.
  app.useStaticAssets(join(folder, 'assets'), {
    prefix: '/assets/',
    index: false,
    immutable: true,
    maxAge: '1y',
  });
  app.useStaticAssets(folder, { index: false });

  const express = app.getHttpAdapter().getInstance();
  express.get(/^\/(?!api(?:\/|$)).*/, (req: Request, res: Response) => {
    if (extname(req.path)) {
      res.status(404).end();
      return;
    }

    res.sendFile(join(folder, 'index.html'));
  });
}
