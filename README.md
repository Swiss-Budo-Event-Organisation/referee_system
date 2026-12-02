# SwissRef

> [!WARNING]
> **Work in progress.** This project is under active development and not yet stable. Features, structure and setup can change at any time, including breaking changes, without prior notice.

A web application for organising referees at budo (judo) events. Referees apply for events, and organisers manage applications, invitations and referee qualifications.

The project consists of a Django backend with a REST API and a React frontend. Everything runs in Docker containers.

## Getting started

You only need [Docker](https://docs.docker.com/get-docker/) with Compose.

```sh
git clone https://github.com/Swiss-Budo-Event-Organisation/referee_system.git
cd referee_system
docker compose up --build
```

This starts the development stack with all the services it needs. Once it is running:

| What | Where |
|---|---|
| Web app | http://localhost:8080 |
| API | http://localhost:8000/api/ |
| Admin interface | http://localhost:8000/admin/ |

The database is set up automatically on startup. To log in, create an admin user:

```sh
docker compose exec app-backend uv run --no-sync manage.py createsuperuser
```

Code changes in `backend/` and `frontend/` take effect without restarting. The one exception is the Celery worker and scheduler: they don't reload, so restart them after changing backend code:

```sh
docker compose restart celery beat
```

After changing dependencies, rebuild with:

```sh
docker compose up --build -V
```

To stop the stack, run `docker compose down`. Add `-v` to also delete the development data.

## Running the tests

With the development stack running:

```sh
docker compose exec app-backend uv run --no-sync manage.py test   # backend
docker compose exec app-frontend npm test                          # frontend
```

The backend tests use their own temporary database, so they don't touch your development data. They can also run without Docker. CI runs more checks than the tests; [CONTRIBUTING.md](CONTRIBUTING.md#checks) lists them with the commands to run them locally.

The frontend has its own notes in [frontend/README.md](frontend/README.md).

## Deployment

A separate production setup is included and serves the app over HTTPS.

1. Copy the settings template and fill in every value:
   ```sh
   cp .env.prod.example .env.prod
   ```
   `.env.prod` contains secrets and is never committed.
2. Build and start:
   ```sh
   docker compose --env-file .env.prod -f docker-compose.production.yml up -d --build
   ```
   Pass `--env-file .env.prod -f docker-compose.production.yml` to every other `docker compose` command for production too, such as `logs`, `exec` or `down`. Without `--env-file`, Compose stops with an error.

By default the frontend and the backend share one domain (`DOMAIN`), with the API under `/api`. To serve the backend from a domain of its own, such as `api.example.ch` next to `example.ch`, set `API_DOMAIN` as well, point both domains at the server and rebuild with `--build`: the frontend is built with the API address. Caddy then serves only the frontend on `DOMAIN` and only the backend on `API_DOMAIN`.

The Django admin (`/admin`) has a section of its own in the [Caddyfile](compose/production/caddy/Caddyfile). To allow it only from some addresses, such as an office or a VPN, set `ADMIN_ALLOWED_IPS`; everyone else gets 403, while the API stays reachable.

The comments in `.env.prod.example` and `docker-compose.production.yml` give the details.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

GNU General Public License v3.0. See [LICENSE](LICENSE).
