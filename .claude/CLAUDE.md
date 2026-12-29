# Stasharr

Self-hosted console that finds scenes in a catalog provider (StashDB or FansDB), sends requests to Whisparr, and checks availability in Stash. This is a fork of `enymawse/stasharr-portal` with a major refactor planned, so existing structure can be changed.

Setup, the dev stack, and the release process are documented in `CONTRIBUTING.md`. Keep that file current instead of repeating it here.

## Layout

- `apps/sp-api`: NestJS 11 API, one folder per feature. External services are in `src/providers/{stash,stashdb,whisparr}`.
- `apps/sp-web`: Angular 21 with PrimeNG. `core/api` holds the HTTP services, `pages` the routed screens, `shared` the reusable components.
- `prisma/`: schema and migrations for the whole repo. Run Prisma from the repo root.
- `compose.yaml`: development services only. `infrastructure/compose/compose.example.yaml` is for people who self-host.

`CONTRIBUTING.md` mentions `packages/shared-types` and `packages/core-domain`, but they do not exist. API types are declared separately in each app, so change both sides together.

## Commands

| Task | Command |
| --- | --- |
| Start the dev stack, apply migrations, and run the API (port 3000) | `pnpm run backend` |
| Start and configure the dev stack only | `pnpm run dev:up` |
| Create the admin account and connect the services (API must be running) | `pnpm run dev:setup` |
| Run the web app (port 4200) | `pnpm run web` |
| Test the API (Jest) | `pnpm --filter ./apps/sp-api test` |
| Test the web app (Vitest) | `pnpm --filter ./apps/sp-web test` |
| Test one web file | `cd apps/sp-web && pnpm exec vitest run <path>` |
| Check workflow files | `docker run --rm -v "$PWD:/repo:ro" -w /repo rhysd/actionlint` |

- The two test suites are independent and can run at the same time.
- `pnpm lint` runs ESLint with `--fix` on the API, so it rewrites files. The API already has lint errors. To check only, run `pnpm exec eslint <files>` in `apps/sp-api` on the files you changed.
- Check web formatting with `pnpm exec prettier --check <files>` in `apps/sp-web`.

## Conventions

### API
- Every route requires the admin session unless it is marked `@Public()`.
- Request bodies need a DTO with `class-validator` rules. Unknown fields are rejected.

### Web
- Use standalone components, signals for state, and `inject()`.
- Never let a form fail silently. If validation stops a submit, show why. Keep form limits the same as the API DTO.

### Database
- Change the schema with a new migration. Do not edit one that has been applied.
- "Table does not exist" locally usually means migrations have not run. Use `pnpm run dev:up`.
- Never run `prisma migrate reset`, `docker compose down -v`, or remove a volume without asking.

### Docker
- Whisparr must be v3. The adapter uses `/api/v3/movie`, and the hotio `latest` tag is v2.
- Pin exact versions of Stash and Whisparr. Bind development ports to `127.0.0.1`, because neither has a login.
- The API runs on the host in development, so integration URLs use `localhost`, not Compose service names.
- `scripts/dev-*.mjs` configure the dev stack. They must stay safe to rerun and never overwrite existing settings. Keep their defaults in step with `compose.yaml`.
- To test against a copy of the stack, use `docker compose -p <name>` with other ports and override the `sp_postgres_data` volume name. That name is fixed, so a copy would otherwise use the real database.
- The Compose snippet in `README.md` must match `compose.example.yaml`.

### Git and releases
- Use Conventional Commits.
- Releases are manual: `gh release create vX.Y.Z -R minaharker86/stasharr-portal --target main` publishes `latest`. Never create one without asking. The tag is the version, and `CHANGELOG.md` is upstream history only.
- Work on a branch. A push to `main` publishes the `edge` image.
- Open pull requests against this fork, not upstream.
- Never run `git push --tags`. Upstream's version tags could publish upstream code as `latest`.
- Keep the GPL-3.0 license and the credit to the original project.

## Planned

`pnpm run dev:seed`, a repeatable script for throwaway development data:

1. Generate test-pattern clips with `ffmpeg`. Do not commit real media.
2. Scan the clips in Stash and add sample metadata through GraphQL.
