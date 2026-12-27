# Architecture

```text
React browser ── REST ──────── Express API ───── MongoDB Atlas
      │                           │                  │
      └──── WebSocket /ws ────────┤                  │
                                  ├─ simulator ──────┘
                                  └─ OpenAI: moderation, commentary, question intent
```

## Data and event flow

`users` stores password hashes and roles. `matches` stores the live `demo` state and archive records. `balls` stores each delivery with a unique `(matchId, seq)` index. `predictions` stores one entry per user, match cycle, innings and over. `chatmessages` stores accepted fan messages.

The simulator creates one delivery approximately every three seconds. In a MongoDB transaction the server advances the sequence, inserts the ball, updates the score, resolves a completed over, and advances or archives innings when needed. Only after commit does the server broadcast the ball. The long-lived `demo` sequence remains increasing across matches. Archive records point to a range of that stream.

On `/ws?matchId=demo&since=N`, the connection registers for live events, fetches stored balls after `N`, sends the ordered replay, and flushes buffered events without duplicates. The client tracks its latest sequence and reconnects with that value. The database remains the history source. Non-ball events are buffered while replay is in progress.

## Predictions

The server checks the match cycle and over against stored state, and transactionally coordinates the check with match updates. A unique index prevents duplicate predictions. An exact run bucket awards 10 points, an adjacent bucket 3, otherwise 0. An innings ending in a partial over leaves that over's predictions unresolved; only completed overs are scored.

## AI and moderation

Chat is authenticated, rate limited, and sent to OpenAI moderation before storage and broadcast. A provider failure rejects posting. Commentary is generated after the ball event, saved separately and broadcast as a commentary update; failure uses a factual template. The model is prompted to use only the ball data, but output is not mechanically verified against every fact.

The question service supports a limited set of match-stat intents. It computes values from recorded match state and balls, and returns a refusal for unavailable data. For unrecognized phrasings, an OpenAI model may select only an allowlisted intent; application code constructs the final numeric answer. A classifier can still misinterpret a question.

## Scaling and failure trade-offs

This is a single-process baseline: the simulator, WebSocket fan-out, and chat limiter are process-local. Multiple backend instances would each run a simulator and would not share live events or rate-limit state. Redis pub/sub, a shared rate limiter, and a distributed simulator lease are potential extensions. Recovery after a server crash depends on clients reconnecting and replaying from MongoDB. Slow database transactions and external network latency can violate the one-second or three-second targets; the local 50-client broadcast test does not establish production performance.
