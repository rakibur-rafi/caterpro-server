# CaterPro API

Express 5 and TypeScript API service. This scaffold starts the server and exposes `GET /api/v1/health`; business APIs and MongoDB wiring are not implemented yet.

## Setup

```sh
npm install
cp .env.example .env
npm run dev
```

The server listens on `PORT` (default `5000`). `CLIENT_ORIGIN` controls the CORS origin (default `http://localhost:3000`). Keep server environment values in this project, separate from the client.

## Commands

```sh
npm run dev
npm run typecheck
npm run build
npm start
```

Health check: `GET http://localhost:5000/api/v1/health`.
