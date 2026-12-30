import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';

/** Call this before anything that sends a response, such as the static files. */
export function configureHttpSecurity(
  app: NestExpressApplication,
  trustProxy: string | undefined,
): void {
  const trusted = parseTrustProxy(trustProxy);
  if (trusted !== null) {
    app.set('trust proxy', trusted);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          // Dashboards on another address cannot embed the app.
          frameAncestors: ["'self'"],
          objectSrc: ["'none'"],
          // Catalogs serve images from their own hosts, and studio icons can come from any site.
          imgSrc: ["'self'", 'data:', 'http:', 'https:'],
          // PrimeVue adds its theme as style elements.
          styleSrc: ["'self'", "'unsafe-inline'"],
        },
      },
      // Many installs use plain HTTP at home, where these do nothing or cause warnings. HSTS is
      // for the reverse proxy to decide, because browsers remember it.
      strictTransportSecurity: false,
      crossOriginOpenerPolicy: false,
      originAgentCluster: false,
    }),
  );
}

/**
 * Reads TRUST_PROXY: the number of proxies in front of the app, or their addresses separated by
 * commas. Returns null when there is no proxy.
 */
export function parseTrustProxy(
  value: string | undefined,
): number | string | null {
  const normalized = value?.trim() ?? '';
  if (['', '0', 'false'].includes(normalized.toLowerCase())) {
    return null;
  }

  if (normalized.toLowerCase() === 'true') {
    // This would let visitors choose their own address and avoid the login limit.
    throw new Error(
      'TRUST_PROXY must be the number of reverse proxies, such as 1, or their addresses.',
    );
  }

  return /^\d+$/.test(normalized) ? Number(normalized) : normalized;
}
