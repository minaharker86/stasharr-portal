# Stasharr Web

The web app, built with Vue 3, PrimeVue, and Pinia. The API serves its build in the Docker image.

- `pnpm run web` from the repo root starts it on `http://localhost:4200`. The API must be running.
- `pnpm --filter ./apps/sp-web test` runs the tests.
- `pnpm --filter ./apps/sp-web build` checks types and builds.

To compare the look of two builds, see "Web Screenshots" in [`CONTRIBUTING.md`](../../CONTRIBUTING.md).

## Pinned packages

`primevue`, `@primeuix/themes`, and `primeicons` are pinned to their last MIT releases. Later major versions have a commercial license, so do not upgrade them.
