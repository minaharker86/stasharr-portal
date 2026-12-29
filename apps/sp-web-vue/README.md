# Stasharr Web (Vue)

The Vue version of the web app. It will replace `apps/sp-web` (Angular) after both have been compared against the dev stack. Until then, the Docker image still ships the Angular app.

- `pnpm run web:vue` from the repo root starts it on `http://localhost:4201`. The API must be running.
- `pnpm --filter ./apps/sp-web-vue test` runs the tests.
- `pnpm --filter ./apps/sp-web-vue build` checks types and builds.

To compare a page with the Angular version, see "Web Screenshots" in [`CONTRIBUTING.md`](../../CONTRIBUTING.md).

## Pinned packages

`primevue`, `@primeuix/themes`, and `primeicons` are pinned to their last MIT releases. Later major versions have a commercial license, so do not upgrade them.
