import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import compression from 'compression';
import { AppModule } from './app.module';
import { configureHttpSecurity } from './http-security';
import { resolveNestLogLevels } from './logging/log-levels';
import { serveWebApp } from './web-app';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: resolveNestLogLevels(),
  });
  const logger = new Logger('Bootstrap');

  configureHttpSecurity(app, process.env.TRUST_PROXY);
  app.use(compression());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  if (process.env.NODE_ENV === 'production') {
    const staticAssetsPath = join(
      process.cwd(),
      'apps/sp-web/dist/sp-web/browser',
    );

    if (existsSync(join(staticAssetsPath, 'index.html'))) {
      serveWebApp(app, staticAssetsPath);
    } else {
      logger.warn(`Static frontend build not found at ${staticAssetsPath}`);
    }
  }

  const port = Number.parseInt(process.env.PORT ?? '3000', 10);
  const host = process.env.HOST ?? '0.0.0.0';

  await app.listen(port, host);
}
void bootstrap();
