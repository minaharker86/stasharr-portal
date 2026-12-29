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
3. Set `SESSION_SECRET` in the root `.env`.
4. Start the development stack and apply migrations with `pnpm run dev:up`.
5. Run the API with `pnpm run backend`.
6. Run the web app with `pnpm run web`.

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

- `pnpm run dev:up` starts all three, waits until they are healthy, and applies migrations.
- `pnpm run dev:db` does the same for Postgres only.
- `pnpm run dev:logs` follows the logs.
- `pnpm run dev:down` removes the containers and keeps the data volumes.

Ports are bound to `127.0.0.1` because Stash and Whisparr run without a login. See `.env.example` for port, API key, and user ID overrides.

First-run setup:

1. Open Stash and complete its setup wizard. Use `/data` as the library folder and keep the config file in `/root/.stash` so it is saved in a volume. Use `/generated`, `/cache`, and `/blobs` for the other paths.
2. Open Whisparr and add `/data` as a root folder. Scene requests need one.
3. In Stasharr's setup, enter the two addresses above and the Whisparr API key. Use `localhost`, not the Compose service names, because the API runs on the host.

Stash and Whisparr share `.dev/media`, mounted at `/data` in both. Git ignores its contents. The stack has no indexer or download client, so Whisparr will not download anything.

## Migration Repair Note

If an older local database reports that migration `20260402142846` was modified after it was applied, run `pnpm run db:repair-runtime-health-migration` once, then rerun `pnpm prisma migrate dev`.

## Repo Structure Overview

- `apps/sp-api` - NestJS backend
- `apps/sp-web` - Angular frontend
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
- `latest` tracks the newest stable tagged release, not the tip of `main`.
- Release images bake `STASHARR_VERSION` from the tag without the leading `v`, so tag `v0.1.0` displays app version `0.1.0` in health, About, and Settings Overview.
- `main` images bake `STASHARR_VERSION=edge-<shortsha>`. Local Docker builds that omit the build arg use `0.0.0-dev`.

The published image is built from the repo-root `Dockerfile`. It installs the workspace, generates the Prisma client, builds the Nest API and Angular frontend, then copies the production runtime artifacts into a separate runtime stage.

## Release And Versioning Flow

Stasharr uses one repo-level product version for the whole repository.

- The canonical version source is root `version.txt`.
- Release tags use `vX.Y.Z`.
- GitHub Releases are created from those tags.
- Root `CHANGELOG.md` is managed by `release-please`.

[`.github/workflows/release-please.yml`](.github/workflows/release-please.yml) runs on pushes to `main` and expects a dedicated `RELEASE_PLEASE_TOKEN` repository secret. Commits land on `main`, `release-please` opens or updates a release PR, and merging that PR updates `version.txt` and `CHANGELOG.md`, creates the `vX.Y.Z` tag, and publishes the GitHub Release.

Versions continue from upstream `0.2.0`. `bootstrap-sha` in `release-please-config.json` marks that upstream release, so the first changelog entry here covers only later commits. It has no effect once this repository has its own release.

### First Release Setup

These steps are needed once, by an owner of the GitHub repository:

1. Enable workflows in the Actions tab. GitHub disables them on new forks.
2. Create a fine-grained personal access token limited to this repository, with read and write access to Contents, Issues, and Pull requests. Save it as the `RELEASE_PLEASE_TOKEN` Actions secret.
3. Enable Issues in the repository settings, so users can report problems and `release-please` can label its pull requests.
4. Push to `main` and wait for the `edge` image to publish. Then make the `stasharr-portal` package public in its package settings.
5. Merge the `release-please` pull request. This publishes the first `latest` image, which the README quick start needs.

Do not push the upstream `v0.1.0` and `v0.2.0` tags to this repository. The publish workflow would release upstream code as `latest`.

## Release-Please Expectations

- The GHCR publish workflow in [`.github/workflows/ghcr-publish.yml`](.github/workflows/ghcr-publish.yml) must already be on `main` before merging a `release-please` PR that will create public tags.
- `release-please` creates the Git tag, and that tag push is what triggers release image publishing.
- Keep the publish workflow aligned with the normalized GHCR image name and OCI source metadata.
- Use Conventional Commit semantics so automated version bumps stay predictable.

## PR And Merge Conventions

- Open pull requests against `main`.
- Keep PR scope focused and update docs when deployment, release, or setup behavior changes.
- Prefer squash merges with Conventional Commit subjects.
- `feat:` bumps the minor version, `fix:` bumps the patch version, and `!` marks a major release.

## Branch Protection And CI Expectations

- Treat the `CI` workflow in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) as the baseline merge gate.
- `CI` runs tests, backend and frontend builds, and a production Docker build on pull requests and pushes to `main`.
- Keep `main` green and avoid merging while required checks are failing.
- If branch protection rules are adjusted, require `CI` for pull requests into `main` and keep release automation workflows enabled.
