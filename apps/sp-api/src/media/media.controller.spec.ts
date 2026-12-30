import type { Response } from 'express';
import { MediaController } from './media.controller';
import type { MediaService } from './media.service';

describe('MediaController', () => {
  it('keeps scripts in an SVG logo from running', async () => {
    const headers = new Map<string, string>();
    const response = {
      setHeader: (name: string, value: string) => headers.set(name, value),
      status: () => ({ end: () => undefined }),
    } as unknown as Response;
    const service = {
      getStashStudioLogo: () =>
        Promise.resolve({
          body: Buffer.from('<svg/>'),
          contentType: 'image/svg+xml',
          contentLength: null,
        }),
    } as unknown as MediaService;

    await new MediaController(service).getStashStudioLogo('1', response);

    expect(headers.get('Content-Type')).toBe('image/svg+xml');
    expect(headers.get('Content-Security-Policy')).toContain('sandbox');
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('Cache-Control')).toBe('private, max-age=86400');
  });
});
