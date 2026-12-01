# Local Setup

## Prerequisites

- Node.js 20+
- npm 10+
- Python 3.11+
- Docker Desktop or Docker Engine

## Install dependencies

```bash
npm install
python -m venv .venv
. .venv/bin/activate
pip install -r services/ai-engine/requirements.txt
```

## Start infrastructure

```bash
docker compose up -d postgres redis
```

## Start the application

In separate terminals, start the API and web application:

```bash
npm run dev:api
npm run dev:web
```

The Angular development server proxies `/api` to the API on `127.0.0.1:3000`.
Production sign-in is not implemented. The optional development identity
adapter is disabled by default on both client and API; do not enable it against
production or a database containing real user data. If enabled for isolated
development, use only the UUID of an existing synthetic test account.

On Windows, use the [tested three-terminal commands](../implementation/AIOS-PHASE-1-EXECUTION-RESULT.md)
for the local API, web preview and Python engine. The default web build is
guest-only. Only when an isolated database, an existing synthetic account
and the API development adapter have separately been configured, start the
matching web profile with:

```powershell
npm.cmd --workspace @aios/web run start -- --configuration isolated --host 127.0.0.1
```

Enter the synthetic account UUID under Settings. This enables a development
header, not a production session. The production build uses a separate
environment with that adapter disabled.

## Stop infrastructure

```bash
docker compose down
```

## Check health

```bash
docker compose ps
curl http://localhost:5432
curl http://localhost:6379
```

## Reset development database

```bash
docker compose down -v
docker compose up -d postgres
```
