# Lab 5 HW3 · Multi-room realtime chat

Two private rooms: Community Appeal Hub and Hẹn Hò Nhưng Không Yêu.

## Run locally

Use Node.js 24, a MongoDB replica set, Firebase Google OAuth and a Pusher Channels application. Copy `.env.example` to `.env`. Authorize the browser hostname in Firebase, and configure the Firebase Admin credential outside the repository.

```powershell
npm ci
npm run build
npm start
```

The API serves the compiled frontend on the same origin. For development start `npm run dev` while the API is running.

## Production configuration

`render.yaml` provides the Node service build, start command, expected environment keys and `/api/health` check. Supply MongoDB Atlas, Firebase and Pusher settings through the hosting environment. Add the Admin credential as the secret file `firebase-service-account.json`, then authorize the deployed hostname in Firebase. The production URL requires a configured hosting account and real service credentials.

[Render Blueprint and secret file documentation](https://render.com/docs/configure-environment-variables)

## Code Contract · Part 2, slide 32

| Requirement | Implementation |
| --- | --- |
| Dual rooms and isolation | Fixed room IDs, scoped MongoDB change stream and signed Pusher private channel authorization. |
| Realtime lifecycle | Effect keyed to room ID. Room changes and sign-out remove handlers and disconnect. History refreshes after subscribe/reconnect and deduplicates by ID. |
| Auth guard | Firebase Admin verifies incoming bearer tokens. Missing or invalid tokens get HTTP 401. Unknown rooms return 404 and out-of-scope channels return 403. |
| Adaptive drawer | Container query switches the drawer at 600 CSS px. Drawer button exposes `aria-expanded` and supports Escape. Main controls have a 44 CSS px minimum target. |
| Verification | `npm test` tests auth, scope and Change Streams. `npm run test:browser` exercises the 599/600 px boundary and checks 24 messages with one active socket. |

Lighthouse Accessibility scored 100/100 on a local responsive signed-in fixture. The browser and API suites use a real MongoDB replica set with Firebase and Pusher service fixtures. The deployment configuration is included. Live cloud traffic and a public URL require production credentials.
