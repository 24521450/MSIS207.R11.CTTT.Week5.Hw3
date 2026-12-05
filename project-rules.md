# Project rules

- The browser may see Firebase web configuration and the Pusher public key and cluster. Keep Firebase Admin credentials and the Pusher secret on the server.
- Require a verified Firebase ID token for history, posting and private-channel authorization. Derive identity and role from verified claims.
- Persist the message before broadcasting. Use the stored ID as the UI key and merge key.
- Scope each subscription to one room and clean it up when leaving.
