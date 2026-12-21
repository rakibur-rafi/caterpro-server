# CaterPro API

Express 5 and TypeScript API service. It verifies Better Auth JWTs against the configured JWKS, loads authoritative roles/account state from MongoDB, and exposes administrator category CRUD plus public active-category reads.

## Setup

```sh
npm install
cp .env.example .env
npm run dev
```

The server listens on `PORT` (default `5000`). `CLIENT_ORIGIN` controls CORS; `MONGODB_URI` and `MONGODB_DB_NAME` configure MongoDB; `JWKS_URL`, `BETTER_AUTH_ISSUER`, and `BETTER_AUTH_AUDIENCE` configure JWT verification. Development defaults use the client at `http://localhost:3000`. Keep server environment values separate from the client.

## Commands

```sh
npm run dev
npm run typecheck
npm run build
npm start
```

Health check: `GET http://localhost:5000/api/v1/health`.

Categories: public `GET /api/v1/categories`; admin `GET/POST /api/v1/admin/categories`, `PATCH/DELETE /api/v1/admin/categories/:id`. Category image URLs are uploaded by the frontend's shared ImgBB utility and saved with the category fields. Protected API requests resolve the Better Auth subject against `_id` in the `user` collection and read the authoritative role and status there.
