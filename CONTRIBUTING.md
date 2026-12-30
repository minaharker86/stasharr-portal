# Contributing to Stasharr

This document keeps local development, repository workflow, and maintainer process details out of the user-facing README.

## Local Development

Development assumes:

- Node.js 22
- `pnpm` 10.32.0
- Docker and Docker Compose

Initial setup:

1. Install dependencies with `pnpm install`.
2. Copy `.env.example` to `.env`.
3. In the root `.env`, set `SESSION_SECRET`, `DEV_ADMIN_PASSWORD`, and `CATALOG_API_KEY`.
4. Run `pnpm run backend` and leave it running. It starts the development stack and the API, creates the admin account, and connects the services.
5. In another terminal, run the web app with `pnpm run web`.

The root `.env` is the local source of truth for `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DATABASE_URL`, and `SESSION_SECRET`. The checked-in `.env.example` points local development at `localhost:5435`.

Before opening a PR, run the repo-level checks that match your change scope:

- `pnpm test`
- `pnpm lint`
- `pnpm --filter ./apps/sp-api build`
- `pnpm --filter ./apps/sp-web build`

## Development Stack

The root [`compose.yaml`](compose.yaml) runs the services Stasharr depends on. The API and web app run on the host.

| Service | Address | Notes |
| --- | --- | --- |
| Postgres | `localhost:5435` | Uses the `POSTGRES_*` values from the root `.env` |
| Stash | `http://localhost:9999` | No password by default |
| Whisparr v3 | `http://localhost:6969` | No login; development API key `0123456789abcdef0123456789abcdef` |

- `pnpm run backend` runs `dev:up`, starts the API, and runs `dev:setup` once the API responds. Stopping it leaves the containers running.
- `pnpm run dev:up` starts all three, waits until they are healthy, applies migrations, and configures Stash and Whisparr.
- `pnpm run dev:setup` creates the Stasharr admin account and connects the services.
- `pnpm run dev:db` does the same for Postgres only.
- `pnpm --filter ./apps/sp-api start:dev` runs only the API, for example with `dev:db` when you do not need Stash or Whisparr.
- `pnpm run dev:logs` follows the logs.
- `pnpm run dev:down` removes the containers and keeps the data volumes.

Ports are bound to `127.0.0.1` because Stash and Whisparr run without a login. See `.env.example` for port, API key, and user ID overrides.

### First-Run Setup

`pnpm run dev:up` also completes the Stash setup wizard and adds the `/data` root folder in Whisparr. It skips either one if it is already configured.

`pnpm run dev:setup` sets up Stasharr itself. `pnpm run backend` runs it on every start, with its output marked `[setup]`. A setup problem does not stop the API. Fix the cause, then run `pnpm run dev:setup` in another terminal while the API is running. It creates the admin account, or signs in if there is one, then connects Stash, Whisparr, and the catalog provider. Integrations that are already configured are left alone. An integration you reset in the web app is connected again on the next start.

It reads these values from the root `.env`:

| Variable | Value |
| --- | --- |
| `DEV_ADMIN_USERNAME` | Defaults to `admin` |
| `DEV_ADMIN_PASSWORD` | Required, at least 12 characters |
| `CATALOG_PROVIDER` | `STASHDB` or `FANSDB` |
| `CATALOG_API_KEY` | API key from your own account with that provider |

Without `CATALOG_API_KEY`, the script connects the other services and you add the catalog provider in the web app. The catalog provider cannot be switched later without resetting it in Stasharr.

If you connect services by hand, use `localhost`, not the Compose service names, because the API runs on the host.

Stash and Whisparr share `.dev/media`, mounted at `/data` in both. Git ignores its contents. The stack has no indexer or download client, so Whisparr will not download anything.

## Web Screenshots

`pnpm run web:screenshots` takes pictures of every web page in light, dark, and mobile layouts, for comparing two builds. It uses made-up data, so it needs Firefox but not the API or the development stack.

1. Build the web app with `pnpm --filter ./apps/sp-web build`.
2. Run `pnpm run web:screenshots`. The pictures go to `.dev/screenshots/current`, which Git ignores.
3. For another build, add `--dist <build folder> --out <folder>`. Use `--only <page>,<page>` for some of the pages.

Two runs of the same build can differ by a few color levels that are too small to see, so allow a small tolerance when comparing. When a page needs a new API route, add it to `scripts/lib/web-fixtures.mjs`. The command reports any route that is missing.

## Migration Repair Note

If an older local database reports that migration `20260402142846` was modified after it was applied, run `pnpm run db:repair-runtime-health-migration` once, then rerun `pnpm prisma migrate dev`.

## Repo Structure Overview

- `apps/sp-api` - NestJS backend
- `apps/sp-web` - Vue frontend, see its [`README.md`](apps/sp-web/README.md)
- `packages/shared-types` - shared DTOs and enums
- `packages/core-domain` - shared domain rules and logic
- `prisma` - Prisma schema and migrations
- `infrastructure` - Docker and deployment assets

## Docker And Deployment Notes For Contributors

- The primary self-hosted install path is the standalone `compose.yaml` from [`README.md`](README.md) or [`infrastructure/compose/compose.example.yaml`](infrastructure/compose/compose.example.yaml). It runs published images and does not require a repo checkout.
- Root `.env` owns the shared database identity for contributor workflows: `POSTGRES_DB`, `POSTGRES_USER`, and `POSTGRES_PASSWORD`.
- Root `.env` also owns `SESSION_SECRET` and the local-development `DATABASE_URL`, which points at `localhost`.
- The self-hosted app container intentionally starts with an empty `DATABASE_URL`; `infrastructure/docker/start-app.sh` rebuilds it with host `postgres`, loads or generates the per-install session secret under `/var/lib/stasharr`, retries `prisma migrate deploy` until Postgres is reachable, and then launches the production server.
- The published runtime exposes `/api/v1/status` for Docker and external health probes. Normal app pages, integration APIs, indexing APIs, and other product routes require the signed local admin session once bootstrap is complete.

## Container Images

Stasharr publishes one production image to GHCR at `ghcr.io/minaharker86/stasharr-portal`, for `linux/amd64` and `linux/arm64`.

- Pushes to `main` publish development tags `edge` and `sha-<shortsha>`.
- Pushes of release tags matching `vX.Y.Z` publish `vX.Y.Z`, `vX.Y`, `vX`, and `latest`.
- Prerelease tags such as `vX.Y.Z-rc.1` publish only that exact tag.
- `latest` tracks the newest stable tagged release, not the tip of `main`.
- Release images bake `STASHARR_VERSION` from the tag without the leading `v`, so tag `v0.1.0` displays app version `0.1.0` in health, About, and Settings Overview.
- `main` images bake `STASHARR_VERSION=edge-<shortsha>`. Local Docker builds that omit the build arg use `0.0.0-dev`.

The published image is built from the repo-root `Dockerfile`. It installs the workspace, generates the Prisma client, builds the Nest API and Vue frontend, then copies the production runtime artifacts into a separate runtime stage.

## Release And Versioning Flow

Pushing a `v*` tag makes a release. The Git tag is the version: the publish workflow bakes it into the image, so there is no version file to update. Versions continue from upstream `0.2.0`, so the first release here is `v0.3.0` or later.

To release:

1. Choose the next `vX.Y.Z` version from the changes since the last release.
2. Check that `CI` and the `edge` image build passed for the latest commit on `main`.
3. Tag that commit and push only the new tag:

   ```bash
   git switch main && git pull
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

4. Wait for [`.github/workflows/ghcr-publish.yml`](.github/workflows/ghcr-publish.yml), then review the generated notes. It checks that the tag is a valid version on `main`, runs the tests, publishes the image, and creates the GitHub Release.

Release notes are kept in [GitHub Releases](https://github.com/minaharker86/stasharr-portal/releases). `CHANGELOG.md` covers only upstream releases up to `0.2.0`.

Every stable `vX.Y.Z` tag also moves `latest`. Never run `git push --tags`: it would push the upstream `v0.1.0` and `v0.2.0` tags. A tag runs the workflow file from its own commit, so the checks above do not cover those tags, and upstream code could be published as `latest`.

After the first `edge` image publishes, an owner must make the `stasharr-portal` package public in its package settings. The README quick start works only after the first release.

## PR And Merge Conventions

- Open pull requests against `main`.
- Keep PR scope focused and update docs when deployment, release, or setup behavior changes.
- Prefer squash merges with Conventional Commit subjects.
- When choosing a version, `feat:` changes call for a minor bump, `fix:` for a patch, and `!` marks a breaking change.

## Branch Protection And CI Expectations

- Treat the `CI` workflow in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) as the baseline merge gate.
- `CI` runs tests, backend and frontend builds, and a production Docker build on pull requests and pushes to `main`. It also fails when a production dependency has a critical advisory. Run `pnpm audit --prod` to see all of them.
- Keep `main` green and avoid merging while required checks are failing.
- If branch protection rules are adjusted, require `CI` for pull requests into `main` and keep the image publishing workflow enabled.
