import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from 'mongoose';
import Pusher from 'pusher';
import { createApp } from '../server/app.js';
import { Message } from '../server/message.js';
import { watchMessages } from '../server/changeStream.js';

test('authenticated room API and MongoDB insert stream', { timeout: 30000 }, async (context) => {
  const uri = process.env.MONGODB_URI;
  assert.ok(uri, 'Set MONGODB_URI to a replica-set connection string.');
  await mongoose.connect(uri, { dbName: 'week5_ex2_test_' + randomUUID(), serverSelectionTimeoutMS: 3000 });
  const published = [];
  let attempts = 0;
  let stopStream;
  let server;

  context.after(async () => {
    try {
      if (server?.listening) await new Promise((resolve) => server.close(resolve));
      await stopStream?.();
      await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });

  stopStream = await watchMessages(async (channel, event, message) => {
    attempts++;
    if (attempts === 1) throw new Error('Simulated transient delivery failure');
    published.push({ channel, event, message });
  });
  const signer = new Pusher({ appId: '123', key: 'fixture-key', secret: 'fixture-secret', cluster: 'ap1' });
  server = createApp({
    async verifyToken(token) {
      if (token === 'fixture-member') return { uid: 'member-1', name: 'Mai' };
      if (token === 'fixture-moderator') return { uid: 'mod-1', name: 'An', moderator: true };
      throw Object.assign(new Error('Rejected token'), { code: 'auth/argument-error' });
    },
    authorizeChannel: (socket, channel) => signer.authorizeChannel(socket, channel),
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');

  const base = 'http://127.0.0.1:' + server.address().port;
  function request(path, { token = 'fixture-member', body, form } = {}) {
    const headers = token ? { authorization: 'Bearer ' + token } : {};
    if (body) headers['content-type'] = 'application/json';
    return fetch(base + path, { headers, method: body || form ? 'POST' : 'GET', body: form ?? (body && JSON.stringify(body)) });
  }

  assert.equal((await request('/api/health')).status, 200);
  const list = await (await request('/api/rooms')).json();
  assert.deepEqual(list.map(({ id }) => id), ['community-appeal', 'hen-ho']);
  assert.equal((await request('/api/rooms', { token: '' })).status, 401);

  const mainRoom = '/api/rooms/community-appeal/messages';
  assert.equal((await request(mainRoom, { token: '' })).status, 401);
  assert.equal((await request(mainRoom, { token: 'invalid' })).status, 401);
  assert.equal((await request(mainRoom, { token: '', body: { text: 'unauthorized' } })).status, 401);
  assert.equal((await request('/api/rooms/missing/messages')).status, 404);
  assert.equal((await request(mainRoom, { body: { text: ' ' } })).status, 400);
  assert.equal((await request(mainRoom, { body: { text: 'a'.repeat(501) } })).status, 400);
  const auth = (channel, token) => request('/api/pusher/auth', {
    token, form: new URLSearchParams({ socket_id: '1.42', channel_name: channel }),
  });
  assert.equal((await auth('private-room-community-appeal', '')).status, 401);
  assert.equal((await auth('private-room-unknown')).status, 403);
  assert.match((await (await auth('private-room-community-appeal')).json()).auth, /^fixture-key:/);

  const result = await request(mainRoom, { body: { text: '  Launch update ', senderUid: 'other', senderName: 'Other', role: 'moderator' } });
  assert.equal(result.status, 201);
  const message = await result.json();
  assert.equal(message.senderUid, 'member-1');
  assert.equal(message.senderName, 'Mai');
  assert.equal(message.role, 'member');
  assert.equal(message.text, 'Launch update');
  assert.deepEqual(await (await request(mainRoom)).json(), [message]);
  assert.deepEqual(await (await request('/api/rooms/hen-ho/messages')).json(), []);

  const second = await request('/api/rooms/hen-ho/messages', { token: 'fixture-moderator', body: { text: 'Room update' } });
  assert.equal(second.status, 201);
  const moderatorMessage = await second.json();
  assert.equal(moderatorMessage.role, 'moderator');
  await Message.updateOne({ _id: message._id }, { $set: { text: 'Edit without broadcast' } });
  for (let i = 0; i < 60 && published.length < 2; i++) await delay(100);
  assert.equal(attempts, 3);
  assert.deepEqual(published.map(({ channel, event, message: data }) => [channel, event, data._id]), [
    ['private-room-community-appeal', 'chat-message', message._id],
    ['private-room-hen-ho', 'chat-message', moderatorMessage._id],
  ]);
});
