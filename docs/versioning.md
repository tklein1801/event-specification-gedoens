# Versioning and releases

The CLI, webapp, MCP service, and workspace packages use one shared version.
Concourse stores the version in the `version` file on the `version` branch,
using the Semver resource with its Git driver.

## Build versions

The Concourse `build` job obtains the next `rc` prerelease version. After
`npm ci`, the Node 24 build task sets the CLI and MCP workspace versions
before running tests and bundling. Both executables embed this version.
The task packs both workspaces and runs `npm publish --dry-run` on the archives.
Pull requests run tests and builds without changing versions or packing releases.

After validating the webapp image, the build job pushes it to GHCR with the
short commit SHA as its tag and saves the RC version on the `version` branch.
The manual `deploy` job uses the image digest from that same successful build.

## Releases

After a successful build, run one of these Concourse jobs manually:

- `release-patch`
- `release-minor`
- `release-major`

The selected job bumps the version and repeats the build for that version.
Two Node 24 tasks publish the checked `npm-packages/cli.tgz` and
`npm-packages/mcp.tgz` archives with public access and the `latest` tag.
Only these tasks receive `((npm.token))`. They skip lifecycle scripts and
finish when npm accepts the upload. Registry visibility may lag behind.

The version update, npm uploads, webapp image push and GitHub release run in
parallel. After a failure, check the version branch and each published artifact
before triggering another release. A new run can bump the version again.

## Initial setup

The semver resource uses `1.3.1` as its initial version. Its Git driver expects
a `version` branch and a `version` file in the repository. Ensure that branch
and file exist before running the pipeline, with a value matching the intended
current project version.

## Updating the pipeline

Apply the pipeline from the same `main` revision that passed `build`. Concourse
stores the job plan separately and reads the task files from the selected
repository revision. For example, `deploy` loads `deploy-files/image-ref` and
passes only the deployment directory and the digest reference to the script.

From the repository root, validate the configuration and review the live diff.

```sh
fly validate-pipeline --strict -c ci/pipeline.yaml -l ci/vars.yaml
fly -t ci set-pipeline -p event-specification-gedoens -c ci/pipeline.yaml -l ci/vars.yaml --check-creds --dry-run
```

Run the second command again without `--dry-run` to apply the reviewed changes.
