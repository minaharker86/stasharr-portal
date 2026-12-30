import { Controller, Get, Req } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import request from 'supertest';
import { configureHttpSecurity, parseTrustProxy } from './http-security';

@Controller('ip')
class IpController {
  @Get()
  getIp(@Req() { ip }: Request) {
    return { ip };
  }
}

describe('configureHttpSecurity', () => {
  let app: NestExpressApplication;

  async function start(trustProxy?: string) {
    const module = await Test.createTestingModule({
      controllers: [IpController],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    configureHttpSecurity(app, trustProxy);
    await app.init();
    return request(app.getHttpServer())
      .get('/ip')
      .set('X-Forwarded-For', '203.0.113.1, 203.0.113.2');
  }

  afterEach(() => app.close());

  it('sends security headers that also work without HTTPS', async () => {
    const { headers } = await start();

    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).not.toContain(
      'upgrade-insecure-requests',
    );
    expect(headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers).not.toHaveProperty('strict-transport-security');
    expect(headers).not.toHaveProperty('x-powered-by');
  });

  it('ignores forwarded addresses by default', async () => {
    const response = await start();
    expect(response.text).toContain('127.0.0.1');
  });

  it.each(['1', 'loopback'])(
    'uses the address that the proxy added with TRUST_PROXY=%s',
    async (trustProxy) => {
      const response = await start(trustProxy);
      expect(response.body).toEqual({ ip: '203.0.113.2' });
    },
  );
});

describe('parseTrustProxy', () => {
  it.each([undefined, '', ' ', '0', 'false'])('is off for %j', (value) => {
    expect(parseTrustProxy(value)).toBeNull();
  });

  it('refuses to trust everyone', () => {
    expect(() => parseTrustProxy('true')).toThrow('TRUST_PROXY must be');
  });
});
