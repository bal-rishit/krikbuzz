# Krikbuzz Live

A mobile-first cricket match centre built with React, Express, MongoDB, native WebSockets, and OpenAI. The `demo` stream continually simulates two-innings matches, retaining completed matches as archives.

## Prerequisites

- Node.js 20 or later and npm.
- MongoDB Atlas or a MongoDB replica set with transaction support.
- An OpenAI API key for chat moderation and AI commentary. Without one, chat posting returns 503 and commentary falls back to a factual template.

## Local setup

1. Run `npm install` in the repository root.
2. Copy `.env.example` to `server/.env`, then configure the Atlas URI, a long random JWT secret, and `OPENAI_API_KEY`. Keep `server/.env` private and never commit it.
3. Run `npm run dev:server` and `npm run dev:client` in separate terminals.
4. Open http://localhost:5173. The API listens on port 4000 by default.

For deployment, set `VITE_API_URL` to the public API origin when building the client. Configure the frontend host to serve `index.html` for client routes such as `/login`, `/signup`, and `/matches`. Set `CLIENT_ORIGIN` to the deployed frontend origin and provide the server variables through the hosting platform. The backend must remain running and support WebSocket upgrades. Use only one simulator instance; the current implementation does not coordinate simulators across instances.

## Accounts

Sign up in the app to create a fan. No fixed or shared credentials are included; create a dedicated test account and supply its credentials privately to evaluators.

To promote an existing account locally, run:

```sh
npm run make-admin --workspace server -- your-account@example.com
```

The command requires the server's database configuration. Sign in again after promotion. The admin-only `POST /api/matches/:id/simulate` endpoint adds a simulated delivery; ordinary signup always creates a fan.

## Tests

```sh
npm test
npm run build --workspace client
```

Optional Atlas integration checks create and remove temporary test records:

```sh
cd server
node integration/chat-check.js
node integration/contracts-check.js
```

The chat test mocks the moderation provider. The contracts test checks admin authorization, grounded answers, replay and local fan-out to 50 WebSocket clients; its elapsed measurement starts at server broadcast, not at delivery creation, and is not a production network load test.

## API and events

- `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login`
- `GET /api/matches`, `GET /api/matches/:id/balls?since=<seq>`
- `POST /api/matches/:id/predictions`, `GET /api/matches/:id/leaderboard`
- `GET /api/matches/:id/chat`, `POST /api/matches/:id/chat`
- `POST /api/matches/:id/ask`, `POST /api/matches/:id/simulate` (admin)
- `GET /ws?matchId=demo&since=<seq>` via a WebSocket upgrade; ball events have `type`, `seq`, and `ball`.

Predictions use zero-based `over` values in the API; the UI displays them as one-based over numbers. Chat posting and predictions require a Bearer token. Chat moderation fails closed with HTTP 503 if the provider cannot be reached, rejects flagged text with 422, and uses an in-memory five-per-ten-second limiter per user.

## Feature status and known limits

- Match scores, archive, ball replay, authentication, predictions, chat, and the question panel are implemented.
- The match is simulated, including simplified player identities and bowling rotation; it is not a live cricket data feed.
- Question answers are computed from stored facts for supported intents. An OpenAI classifier maps some other phrasings to supported intents; unknown questions are refused. Individual player statistics are available only for simulated numbered batters, not legacy generic labels.
- OpenAI commentary is asynchronous and falls back to a template if unavailable. Model output can still introduce unsupported details despite the prompt.
- The chat limiter is local to one API process, is reset on restart, and is not a distributed security boundary. Chat is filtered with OpenAI moderation; moderation cannot guarantee detection of every abusive message.
- Delivery recovery after a committed database transaction but before WebSocket broadcast requires reconnect/replay; connected clients are not actively healed if that process dies before broadcasting. Multi-instance fan-out and simulator coordination are not implemented.
- Deployment, production network load testing, sustained availability, and complete accessibility review remain to be done.

## AI usage log

- OpenAI moderation (`omni-moderation-latest`) classifies submitted chat before storage and broadcast.
- OpenAI Responses API generates short ball commentary from structured delivery facts and classifies unsupported question phrasings into an allowed set of intents. Question numbers are calculated by application code from MongoDB; the model does not supply numeric answers.
- Codex assisted with design, implementation, tests, and documentation. Review all generated code and configure the OpenAI key and production environment before deployment.
