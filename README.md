# Equipment Tracker

A small equipment inventory app built with React, Express, SQLite, and Socket.IO. The UI and API use JavaScript throughout. It is structured so the data flow is easy to follow: React calls an Express route, the route uses a prepared SQLite statement, and successful changes are broadcast to other connected clients.

## Requirements

- Node.js 20 or newer and npm for local development
- Docker and Docker Compose for the single-container setup

## Local development

1. Install server dependencies:

   ```sh
   cd server
   npm install
   ```

2. Set login credentials and a private JWT secret in the server terminal. `dotenv` also reads `server/.env` if you create one:

   ```sh
   # PowerShell
   $env:AUTH_USERNAME = "admin"
   $env:AUTH_PASSWORD = "change-this-password"
   $env:JWT_SECRET = "replace-with-a-long-random-secret"
   npm start
   ```

   The API listens on `http://localhost:3000`. The SQLite file is created at `server/data/equipment.sqlite` by default.

3. In a second terminal, install and start the client:

   ```sh
   cd client
   npm install
   npm run dev
   ```

   Open the Vite URL (usually `http://localhost:5173`). Vite proxies `/api` and `/socket.io` to port 3000, including WebSocket traffic.

## Demo login

- Username: `demo`
- Password: `EquipmentDemo2026!`

## Docker

Copy the example environment file and replace the sample credentials and secret:

```sh
cp .env.example .env
```

Then build and run the app:

```sh
docker compose up --build
```

Open `http://localhost:3000`. Express serves the built React files and API from the same container. Compose mounts the named `equipment-data` volume at `/app/data`, where SQLite stores its database. Stop the app with `docker compose down`; the named volume keeps the database between restarts. To remove the persisted database as well, use `docker compose down --volumes`.

## Login and configuration

The one application user is configured with these environment variables:

| Variable | Purpose |
| --- | --- |
| `AUTH_USERNAME` | Login username |
| `AUTH_PASSWORD` | Login password |
| `JWT_SECRET` | Secret used to sign and verify tokens |
| `PORT` | HTTP port (defaults to `3000`) |
| `DATABASE_PATH` | SQLite file path (defaults to `server/data/equipment.sqlite`) |

Login is `POST /api/auth/login`. It returns a signed JWT that expires after eight hours. The equipment API requires `Authorization: Bearer <token>`. Socket.IO clients pass the same token in the connection `auth` object. The browser keeps the token in memory, so refreshing the page requires signing in again.

## API

All equipment endpoints require a valid bearer token. JSON requests use `Content-Type: application/json`.

| Method | Path | Description | Success |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Check the configured username and password | `200` with token |
| `GET` | `/api/equipment` | List equipment, ordered by ID | `200` with an array |
| `GET` | `/api/equipment/:id` | Read one equipment record | `200` with a record |
| `POST` | `/api/equipment` | Create an equipment record | `201` with created record |
| `PUT` | `/api/equipment/:id` | Replace name, type, and status | `200` with updated record |
| `DELETE` | `/api/equipment/:id` | Delete a record | `204` |

Create and update bodies have the same shape:

```json
{
  "name": "Survey drone",
  "type": "Electronics",
  "status": "available"
}
```

Valid statuses are `available`, `in_use`, `maintenance`, and `retired`. Invalid input or IDs return `400`, missing records return `404`, and missing or invalid credentials return `401`. Successful create, update, and delete operations emit the Socket.IO event `equipment:changed` with an action and the changed record (or deleted ID).

## Design decisions

- The API routes, database setup, authentication middleware, and app startup are kept in separate files so each part has one clear responsibility.
- `better-sqlite3` statements use placeholders for user-provided values. The database also has a `CHECK` constraint for status, so invalid statuses cannot be stored even if a caller bypasses route validation.
- Updates replace the three editable fields with `PUT`; status changes therefore use the same validated update path and live event as other edits.
- A single JWT middleware protects all equipment routes. Socket.IO verifies the same token before accepting a connection.
- The Docker build compiles the client separately, then copies that static build and the server into one runtime image. SQLite remains writable through a named Compose volume.
