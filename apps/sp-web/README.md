# Stasharr Web

The web app, built with Vue 3, PrimeVue, and Pinia. The API serves its build in the Docker image.

- `pnpm run web` from the repo root starts it on `http://localhost:4200`. The API must be running.
- `pnpm --filter ./apps/sp-web test` runs the tests.
- `pnpm --filter ./apps/sp-web build` checks types and builds.

To compare the look of two builds, see "Web Screenshots" in [`CONTRIBUTING.md`](../../CONTRIBUTING.md).

## Look

The look follows [Seerr](https://github.com/seerr-team/seerr): the gray, indigo, and purple colors of Tailwind 3, and the Inter font. Seerr has no light theme, so ours uses the same colors on light surfaces.

- `src/styles.scss` has the colors, corners, and shadows as CSS variables. Use these in components instead of fixed values.
- `src/theme.ts` gives PrimeVue the same colors. Change both files together.
- `src/shared/_seerr.scss` has the mixins for buttons and picture cards.

## Pinned packages

`primevue`, `@primeuix/themes`, and `primeicons` are pinned to their last MIT releases. Later major versions have a commercial license, so do not upgrade them.
