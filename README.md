# Lab 5 Exercise 2 · Realtime chat

This exercise upgrades the three rooms from Lab 4 Forum Ex3. The React client receives room messages through Pusher Channels and uses Firebase's modular Google sign-in. Express 5 verifies Firebase ID tokens. A Mongoose 8 change stream publishes MongoDB inserts to each room's private channel.

## Setup

1. Use Node.js 24 and a MongoDB replica set or sharded cluster. An Atlas deployment or a local single-node replica set works.
2. In Firebase Authentication, enable Google sign-in and authorize the frontend hostname. Copy the web app's API key, auth domain, and project ID into the matching `VITE_FIREBASE_*` entries. Set `FIREBASE_PROJECT_ID` to the same project on the server.
3. Make Firebase Admin Application Default Credentials available to the server. For local development, `GOOGLE_APPLICATION_CREDENTIALS` can point to a service-account file outside the repository.
4. Set the Pusher app ID, key, secret, and cluster. Copy the public key and cluster to the corresponding `VITE_PUSHER_*` entries. The app ID and secret are used only by the server.

```powershell
npm ci
Copy-Item .env.example .env
# Fill in .env, then run:
npm run build
npm start
```

Open [http://127.0.0.1:3001](http://127.0.0.1:3001) or the authorized hostname. During frontend development, run `npm start` and `npm run dev` in separate terminals. Vite reads settings from the project-level `.env` and proxies `/api` to Express.

The default local database is `week5_chat`. Historical Forum data uses the earlier schema and lacks verified Firebase sender IDs. This exercise uses the new schema in its own database.

## Message flow

- `GET /api/rooms/:roomId/messages` returns up to 100 recent messages.
- `POST /api/rooms/:roomId/messages` accepts `{ "text": "..." }`. The server derives sender and role from the authenticated token and returns the persisted record.
- `POST /api/pusher/auth` signs subscriptions to the three known private room channels for signed-in users. All signed-in users may join these three rooms.
- The change stream observes inserts and emits `chat-message` with the persisted `_id`. A failed publish is retried from the last acknowledged change within the server session. Opening or reconnecting a room also reloads recent history, and messages are merged by `_id`.
- Room changes and logout remove listeners, unsubscribe and disconnect. The Pusher effect depends only on `roomId`. Connection state and messages can update independently of that effect.

## Checks

`npm test` requires a MongoDB replica set. It uses a temporary database and exercises token rejection, room authorization, sender normalization, room isolation, insert-only publication and recovery from a simulated publisher failure.

Run `npm run test:browser` with the same replica set and Google Chrome installed. It drives the real React and Pusher JS client in Chrome with local Firebase and Pusher transport fixtures, then checks 20 sends, a broadcast received from another request, room changes, and logout. The test uses a real MongoDB change stream. In the verified run, the maximum active Pusher sockets was 1, sending 20 messages opened 0 additional sockets, and logout left 0 sockets.

For a cloud smoke test, sign into two browser windows with the same app configuration and enter the same room. Send at least 20 messages and check that each window has one active Pusher WebSocket. Switch rooms and verify that the prior socket closes. Log out and verify that the remaining socket closes. A request to a message endpoint without a bearer token should return HTTP 401.

References: [Firebase ID-token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [Pusher private channels](https://pusher.com/docs/channels/using_channels/private-channels/), [MongoDB Change Streams](https://www.mongodb.com/docs/manual/changestreams/).

The production audit reported no high or critical findings and eight moderate findings through Firebase Admin's optional Google Cloud Firestore and Storage dependency paths. This application uses Firebase Auth and MongoDB.
