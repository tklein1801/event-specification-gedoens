# Event Specification Gedoens

Event Specification Gedoens is a Turborepo containing a command-line tool and a fully client-side React application for inspecting and migrating AsyncAPI specifications. Both surfaces use one shared migration engine, so JSON and YAML documents are transformed identically.

## Monorepo structure

```text
apps/
└── webapp/              React, Vite and Tailwind browser application
packages/
├── cli/                 Published `@tklein1801/esg-cli` CLI
├── migration-core/      Browser- and CLI-safe parsing and migration API
├── ui/                  Shared shadcn/ui components and design tokens
├── eslint-config/       Shared flat ESLint configurations
└── typescriptconfig/    Shared TypeScript configurations
```

The root uses npm Workspaces and Turborepo. Package builds run before dependent app and CLI tasks, and generated `dist/` folders are cached locally by Turbo.

## Requirements and installation

- Node.js 20.19 or newer (Node.js 22 is used in CI)
- npm 11

```sh
git clone https://github.com/tklein1801/event-specification-gedoens.git
cd event-specification-gedoens
npm install
```

## Development commands

Run all commands from the repository root:

```sh
npm run dev          # start workspace development processes (including Vite)
npm run build        # build all apps and packages
npm run test         # run all Vitest suites once
npm run lint         # lint all source and test files
npm run typecheck    # type-check every workspace
npm run format       # format the repository
```

Target an individual workspace when needed:

```sh
npm run dev --workspace @tklein1801/esg-webapp
npm run test --workspace @event-specification-gedoens/migration-core
npm run build --workspace @tklein1801/esg-cli
```

## Web application

Start the local application with `npm run dev` and open the Vite URL shown in the terminal. The responsive two-column interface supports:

- pasted JSON or YAML; duplicate JSON object keys are accepted and the last value is retained;
- `.json`, `.yaml`, and `.yml` file uploads;
- both migration directions;
- validation, loading, success, and error states;
- formatted results, clipboard copy, and local download.

Migration happens entirely in the browser. Specifications are never uploaded to a server.

## Web application deployment

The Concourse deploy job pulls the built image by digest and starts it using its
commit tag, so `docker ps` shows the GHCR image name. Start the job manually
after a successful build. The server needs Docker Compose with `up --wait` support
and access to GHCR. The pipeline supplies the registry credentials temporarily.

The deployment directory can contain an optional `.env` file. Set
`WEBAPP_BIND_ADDRESS` and `WEBAPP_PORT` there to change the default host binding
of `127.0.0.1:8080`. Configure a reverse proxy for external access, or explicitly
choose another bind address. The container listens on port 8080.

For a manual Compose deployment, run `docker compose up -d` to use `:latest`.
Set `WEBAPP_TAG` to a suffix such as `:1.0.0` or `@sha256:<digest>` to select
another image. The pipeline records the digest for rollback. Compose uses its
normal project name, derived from the deployment directory unless overridden by
`COMPOSE_PROJECT_NAME` or another Compose setting.

### Migrating an existing deployment

The previous deployment used a separate, hash-based Compose project. Before the
first deployment with the new naming, allow a brief interruption and migrate it
on the server (do not run these commands during another deployment):

1. Change to the deployment directory. Find the old project name with
   `docker ps` (the part before `-web-1`), and record it as `OLD_PROJECT`.
   Verify it belongs to this application. Record the image digest from
   `.deploy-image` and keep the existing `compose.yml` and `.deploy-image` files.
2. Ensure the old digest is available locally with `docker image inspect` and
   back up `compose.yml` and `.deploy-image` outside the deployment directory.
   Ensure the new build image is available in GHCR before stopping the service.
3. Stop only the old service using
   `docker compose -p "$OLD_PROJECT" -f compose.yml stop web`, then run the
   new Concourse deploy job. Confirm the new service is healthy with `docker ps`.
4. Once healthy, remove the old stopped container with
   `docker compose -p "$OLD_PROJECT" -f <backup-compose-file> rm -f web`.
   Do not remove volumes.

If the new deployment fails, stop any new-project service first. Restore the
backed-up `compose.yml` and `.deploy-image`, then start the previous service
with its recorded digest: set `WEBAPP_TAG` to the digest suffix
`@sha256:<digest>` and run
`docker compose -p "$OLD_PROJECT" -f compose.yml up -d --no-deps --pull never --wait web`.
Do not remove the old container until the new service is healthy.

## CLI

Build and link the CLI locally:

```sh
npm run build --workspace @tklein1801/esg-cli
npm link --workspace @tklein1801/esg-cli
```

Use any of the executable aliases (`esg`, `event-schema-gedoens`, or `event-specification-gedoens`):

```sh
esg list-events asyncapi.yaml
esg list-messages asyncapi.json
esg list-schemas asyncapi.yaml
esg migrate to-structured asyncapi.yaml
esg migrate to-unstructured asyncapi.json
esg migrate to-structured asyncapi.yaml --event-key OrderCreated > order.yaml
```

With `--event-key`, the input file stays unchanged. The CLI prints only the selected schema to stdout in the file's format. Use the exact, case-sensitive key from `components.schemas` **after migration**. Local references are expanded. A blank or unknown key fails with exit code 1.

Without `--event-key`, migration overwrites the supplied file after a successful transformation and preserves JSON/YAML based on the file extension. Use `--verbose` for debug output, `--silent` to suppress logs, and `esg --help` for the complete command reference.

## Skill installation

The Solace Event Portal skill can be installed with `npx skills`:

```sh
npx skills add https://github.com/tklein1801/event-specification-gedoens --skill solace-event-portal
```

The skill is then available in compatible AI development environments.

## Shared migration core

`@event-specification-gedoens/migration-core` contains every parser, validator, navigator, CloudEvent transformer, and serializer used by the CLI and web app. It has no React, CLI, filesystem, or other Node-specific dependency.

Its public API accepts a YAML/JSON string or an object:

```ts
import { migrateAsyncApi, migrateAsyncApiText } from '@event-specification-gedoens/migration-core';

const document = migrateAsyncApi(sourceObject, 'to-structured');
const schema = migrateAsyncApi(sourceObject, 'to-structured', 'OrderCreated');
const json = migrateAsyncApiText(yamlSource, 'to-structured', 'json', 'OrderCreated').content;
const { content } = migrateAsyncApiText(yamlSource, 'to-unstructured');
```

Invalid input is reported as `InvalidAsyncApiSpecification` with a stable error code. See [the migration reference](docs/migrate-command.md) for transformation details and limitations.

## Adding apps or packages

Create a directory under `apps/` or `packages/` with its own `package.json`. Extend a configuration from `@event-specification-gedoens/typescript-config`, consume the shared ESLint config, and expose any of `build`, `dev`, `test`, `lint`, and `typecheck` that apply. Turbo discovers the workspace automatically through the root `workspaces` declaration.

Reusable React components belong in `packages/ui`, not in an individual app. Its `components.json`, Tailwind source scanning, CSS variables, and shadcn-compatible aliases keep generated components shared.

## CI and releases

Concourse runs tests, builds the project and checks both npm archives with a dry run. Successful builds push the validated webapp image to GHCR with a commit tag and save an RC version. A manual `release-patch`, `release-minor`, or `release-major` job publishes the CLI and MCP packages to npm, pushes the release image and creates a GitHub release. See [versioning and releases](docs/versioning.md) for setup and details.

## Documentation

- [Migration command reference](docs/migrate-command.md)
- [Structured and unstructured CloudEvents](docs/structured-vs-unstructured.md)
- [MCP service reference](docs/mcp.md)

## License

This project is licensed under the [MIT License](LICENSE).

## Known issues

- The Solace EP SDK is not fully up to date (the version in use is about two years old) and unfortunately does not provide the latest payloads and features in some areas.
- Empty Strings in the payload will not be corretly applied to the object.
