import { once } from 'node:events';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import mongoose from 'mongoose';
import Pusher from 'pusher';
import { createApp } from './app.js';
import { watchMessages } from './changeStream.js';

const variables = ['MONGODB_URI', 'FIREBASE_PROJECT_ID', 'PUSHER_APP_ID', 'PUSHER_KEY', 'PUSHER_SECRET', 'PUSHER_CLUSTER'];
let stopStream;
let server;

async function stop() {
  const closed = server?.listening ? new Promise((resolve) => server.close(resolve)) : undefined;
  await stopStream?.();
  await closed;
  await mongoose.disconnect();
}

try {
  const missing = variables.filter((name) => !process.env[name]);
  if (missing.length) throw new Error('Missing configuration: ' + missing.join(', '));

  const env = process.env;
  const firebase = getAuth(initializeApp({ projectId: env.FIREBASE_PROJECT_ID }));
  const pusher = new Pusher({
    appId: env.PUSHER_APP_ID, key: env.PUSHER_KEY, secret: env.PUSHER_SECRET,
    cluster: env.PUSHER_CLUSTER, useTLS: true, timeout: 5000,
  });
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  stopStream = await watchMessages((...args) => pusher.trigger(...args));
  server = createApp({
    verifyToken: (token) => firebase.verifyIdToken(token, true),
    authorizeChannel: (socketId, channel) => pusher.authorizeChannel(socketId, channel),
  }).listen(Number(env.PORT ?? '3001'), env.HOST ?? '127.0.0.1');
  await once(server, 'listening');
  console.log('Chat listening on port ' + server.address().port);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} catch (error) {
  console.error('Chat startup failed:', error.code ?? (error.name === 'Error' ? error.message : error.name));
  await stop();
  process.exitCode = 1;
}
