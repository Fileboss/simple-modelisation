# simple-modelisation

A lightweight, collaborative web app where developers draw:

- **System design diagrams**: Components wearing market-product Skins (PostgreSQL, Redis, Kafka…), grouped in Zones, with Hosting and Provider badges.
- **MCDs** in Merise or UML, with their MLD and PostgreSQL script.

Projects live in the browser. Share one and it syncs in real time with whoever holds the link; AI agents can read and edit Shared Projects over MCP and export Diagrams as SVG or PNG.

![The MCD of simple-modelisation's own data model, with its MLD and the properties of an Entity](docs/images/mcd.png)

## Run it locally

Node 26 and pnpm are needed.

```sh
pnpm install
make dev     # the app on http://localhost:5173, the sync server on :3000
make lint test
```

Add the MCP server to Claude Code:

```sh
claude mcp add --transport http simple-modelisation http://localhost:3000/mcp
```

## Deploy

One Docker image, `ghcr.io/fileboss/simple-modelisation:X.Y.Z`, serves the app, the sync and the MCP endpoint. [docs/deploy.md](docs/deploy.md) lists its settings, the relay mode and the reverse-proxy setup; `docker-compose.yml` and `docker-compose.public.yml` are ready-made examples.

## Learn more

- [GLOSSARY.md](GLOSSARY.md): the vocabulary (Project, Diagram, Component, Skin, Zone…)
- [docs/adr/](docs/adr/): the architecture decisions
- [CHANGELOG.md](CHANGELOG.md) and [BACKLOG.md](BACKLOG.md)
