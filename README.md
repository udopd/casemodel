# CASEMODEL

A local-first web CASE workbench for IDEF0, DFD and IDEF3 process modeling, with an architectural path to ERwin-style data modeling.

See [the architecture baseline](docs/ARCHITECTURE.md) for confirmed requirements, module boundaries, the domain model, diagnostics, persistence, exports, delivery stages and open technical decisions.

Use [TASKLIST.md](TASKLIST.md) to track the foundation required for parallel feature development and resume work across sessions.

The product interface is Russian. Source code and engineering documentation are English.

## GitHub Pages

The Pages workflow publishes the tested static export from `allfusion-bpwin` at
`https://udopd.github.io/casemodel/`. A repository maintainer enables it under
**Settings → Pages → Build and deployment → Source → GitHub Actions**. The
`github-pages` environment must allow deployments from `allfusion-bpwin`.

## Run from the repository with Docker

With Docker Engine and the Compose plugin, run these commands from the repository root.

```sh
docker build -t casemodel:local .
docker compose up -d --wait --wait-timeout 60
```

Open `http://localhost:8080/` or use the server address for a remote installation. Set `CASEMODEL_PORT` to change the published port. Set `CASEMODEL_BIND=127.0.0.1` when a reverse proxy on the same host terminates HTTPS.

## Deploy an image from GHCR

The Container workflow tests the Nginx image and publishes it as `ghcr.io/udopd/casemodel:<full-commit-sha>` on successful pushes to `main` or `allfusion-bpwin`. It publishes a Linux amd64 image. On other architectures, build from the repository on the target host.

Copy `compose.yaml` to `/opt/bpwin` and create `/opt/bpwin/.env` with the image reference from the successful workflow. Use a digest when recording a release for rollback. If the package is private, authenticate to GHCR with an account and token that can read the package.

```dotenv
CASEMODEL_IMAGE=ghcr.io/udopd/casemodel:<full-commit-sha>
CASEMODEL_BIND=127.0.0.1
CASEMODEL_PORT=8080
```

Use the following commands in `/opt/bpwin` after configuring the image reference.

```sh
docker compose pull
docker compose up -d --wait --wait-timeout 60
curl -fsS http://127.0.0.1:8080/editor/ >/dev/null
```

Run one update at a time over SSH. Before changing the image, keep a copy of the active `compose.yaml` and `.env` with the known-good digest. If an update fails, restore both files, run the same commands and verify the editor again. Keep the previous image until the new release passes its health check.

Projects are stored in the user's browser. Keep the same public origin across upgrades so returning users can access their saved projects.
