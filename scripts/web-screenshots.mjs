// Takes screenshots of a production build of the web app, using made-up data.
// Use it to compare two builds, for example before and after a style change.
//
//   node scripts/web-screenshots.mjs [--dist <build folder>] [--out <folder>] [--only <name>,<name>]
//
// It needs Firefox, but not the API or the development stack.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { resolveFixture } from './lib/web-fixtures.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const { values: options } = parseArgs({
  options: {
    dist: { type: 'string', default: join(root, 'apps/sp-web/dist/sp-web/browser') },
    out: { type: 'string', default: join(root, '.dev/screenshots/current') },
    only: { type: 'string' },
  },
});
const dist = resolve(options.dist);
const out = resolve(options.out);

const CONCURRENCY = 4;
const CAPTURE_TIMEOUT_MS = 45_000;
/** The page counts as finished when it has requested nothing for this long. */
const QUIET_MS = 1_200;

const VARIANTS = [
  { name: 'desktop-light', width: 1440, height: 900, dark: false },
  { name: 'desktop-dark', width: 1440, height: 900, dark: true },
  { name: 'mobile-dark', width: 390, height: 844, dark: true },
];

// `fixed` captures one screen instead of the full page. `click` is pressed once it appears.
const PAGES = [
  { name: 'login', path: '/login', state: 'logged-out' },
  { name: 'bootstrap', path: '/bootstrap', state: 'bootstrap' },
  { name: 'setup', path: '/setup', state: 'setup' },
  { name: 'home', path: '/home' },
  { name: 'scenes', path: '/scenes' },
  { name: 'scenes-filtered', path: '/scenes?sort=TITLE&dir=ASC&tags=tag-1&tagNames=Tag%201' },
  { name: 'scenes-empty', path: '/scenes', state: 'empty' },
  { name: 'scenes-error', path: '/scenes', state: 'error' },
  { name: 'scenes-degraded', path: '/scenes', state: 'degraded' },
  { name: 'scene', path: '/scene/scene-1' },
  { name: 'scenes-selected', path: '/scenes', click: '.scene-select input', fixed: true },
  { name: 'request-dialog', path: '/scenes', click: '.request-cta', fixed: true },
  { name: 'studio-dialog', path: '/scenes?studio=studio-1', fixed: true },
  { name: 'performer-dialog', path: '/performers?performer=performer-1', fixed: true },
  { name: 'scene-dialog', path: '/scenes?scene=scene-1', fixed: true },
  { name: 'acquisition', path: '/acquisition' },
  { name: 'library', path: '/library' },
  { name: 'performers', path: '/performers' },
  { name: 'performer', path: '/performer/performer-1' },
  { name: 'studios', path: '/studios' },
  { name: 'studio', path: '/studio/studio-1' },
  { name: 'settings', path: '/settings' },
  { name: 'settings-integrations', path: '/settings/integrations' },
  { name: 'settings-indexing', path: '/settings/indexing' },
  { name: 'settings-account', path: '/settings/account' },
  { name: 'settings-about', path: '/settings/about' },
];

const CONTENT_TYPES = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const problems = new Set();

/** Serves the build and the fixtures for one capture. */
async function startServer(page, variant) {
  const indexHtml = await readFile(join(dist, 'index.html'), 'utf8');
  const held = [];
  let quietTimer;
  let clicked = !page.click;

  const touch = () => {
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => {
      if (!clicked) {
        return;
      }
      for (const response of held.splice(0)) {
        response.writeHead(204).end();
      }
    }, QUIET_MS);
  };

  // Firefox takes the screenshot at the load event, so an unfinished image delays it.
  const click = page.click
    ? `<script>
        const timer = setInterval(() => {
          const target = document.querySelector(${JSON.stringify(page.click)});
          if (!target) return;
          clearInterval(timer);
          target.click();
          fetch('/__clicked');
        }, 50);
      </script>`
    : '';
  const theme = variant.dark ? 'dark' : 'light';
  // Images below the first screen are lazy and would stay blank in a full-page picture.
  const head = `<head><script>
      localStorage.setItem('sp-theme', '${theme}');
      new MutationObserver(() => {
        for (const image of document.querySelectorAll('img[loading="lazy"]')) {
          image.loading = 'eager';
        }
      }).observe(document, { childList: true, subtree: true });
    </script>`;
  const html = indexHtml
    .replace('<head>', () => head)
    .replace('</body>', () => `<img src="/__hold" alt="" style="display:none">${click}</body>`);

  const server = createServer(async (request, response) => {
    touch();
    const url = new URL(request.url, 'http://localhost');
    const send = (status, type, body) =>
      response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(body);

    if (url.pathname === '/__hold') {
      held.push(response);
    } else if (url.pathname === '/__clicked') {
      clicked = true;
      send(200, 'text/plain', '');
    } else if (url.pathname.startsWith('/__image/')) {
      const [, , size, label] = url.pathname.split('/');
      const [width, height] = size.split('x').map(Number);
      send(200, 'image/svg+xml', placeholder(width, height, decodeURIComponent(label)));
    } else if (url.pathname.startsWith('/api/')) {
      const fixture = resolveFixture(request.method, url.pathname, page.state ?? 'ready');
      if (!fixture) {
        problems.add(`No fixture for ${request.method} ${url.pathname}`);
      }
      const { status, body } = fixture ?? { status: 404, body: { message: 'No fixture' } };
      send(status, 'application/json', JSON.stringify(body));
    } else if (extname(url.pathname)) {
      const file = resolve(dist, `.${decodeURIComponent(url.pathname)}`);
      const content = file.startsWith(dist + sep) ? await readFile(file).catch(() => null) : null;
      if (content) {
        send(200, CONTENT_TYPES[extname(file)] ?? 'application/octet-stream', content);
      } else {
        problems.add(`Missing file ${url.pathname}`);
        send(404, 'text/plain', '');
      }
    } else {
      send(200, 'text/html', html);
    }
  });

  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    stop() {
      clearTimeout(quietTimer);
      server.closeAllConnections();
      server.close();
    },
  };
}

function placeholder(width, height, label) {
  const hue = [...label].reduce((sum, letter) => sum + letter.charCodeAt(0) * 7, 0) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect width="100%" height="100%" fill="hsl(${hue} 35% 45%)"/>
    <text x="50%" y="50%" fill="#fff" font-family="sans-serif" font-size="${height / 8}"
      text-anchor="middle" dominant-baseline="middle">${label.replace(/[<&]/g, '')}</text>
  </svg>`;
}

async function capture(page, variant) {
  const file = join(out, `${page.name}.${variant.name}.png`);
  const profile = await mkdtemp(join(tmpdir(), 'stasharr-screenshots-'));
  const server = await startServer(page, variant);
  try {
    await rm(file, { force: true });
    await writeFile(
      join(profile, 'user.js'),
      [
        'user_pref("ui.prefersReducedMotion", 1);',
        'user_pref("datareporting.policy.dataSubmissionEnabled", false);',
        'user_pref("app.normandy.enabled", false);',
      ].join('\n'),
    );
    const size = page.fixed ? `${variant.width},${variant.height}` : `${variant.width}`;
    await run('firefox', [
      '--headless',
      '--no-remote',
      '--profile',
      profile,
      `--window-size=${size}`,
      '--screenshot',
      file,
      server.origin + page.path,
    ]);
    if (!existsSync(file)) {
      throw new Error('Firefox did not write the file');
    }
  } finally {
    server.stop();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

function run(command, args) {
  return new Promise((done, fail) => {
    const child = spawn(command, args, {
      stdio: 'ignore',
      env: { ...process.env, TZ: 'UTC', LC_ALL: 'en_US.UTF-8' },
      timeout: CAPTURE_TIMEOUT_MS,
    });
    child.once('error', fail);
    child.once('exit', (code, signal) =>
      code === 0 ? done() : fail(new Error(`${command} stopped with ${signal ?? code}`)),
    );
  });
}

if (!existsSync(join(dist, 'index.html'))) {
  console.error(`No build in ${dist}. Run "pnpm --filter ./apps/sp-web build" first.`);
  process.exit(1);
}

const only = options.only?.split(',');
const unknown = only?.filter((name) => !PAGES.some((page) => page.name === name)) ?? [];
if (unknown.length > 0) {
  console.error(`Unknown page "${unknown}". Use one of: ${PAGES.map((p) => p.name).join(', ')}`);
  process.exit(1);
}
const jobs = PAGES.filter((page) => !only || only.includes(page.name)).flatMap((page) =>
  VARIANTS.map((variant) => ({ page, variant })),
);

await mkdir(out, { recursive: true });
const total = jobs.length;
let saved = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      try {
        await capture(job.page, job.variant);
        saved += 1;
      } catch (error) {
        problems.add(`${job.page.name} (${job.variant.name}): ${error.message}`);
      }
    }
  }),
);

console.log(`Saved ${saved} of ${total} screenshots in ${out}`);
for (const problem of problems) {
  console.error(problem);
}
process.exitCode = problems.size > 0 ? 1 : 0;
