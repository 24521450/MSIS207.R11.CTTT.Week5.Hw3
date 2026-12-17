import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import Pusher from 'pusher';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { createApp } from '../server/app.js';
import { watchMessages } from '../server/changeStream.js';

const { MONGODB_URI } = process.env;
assert.ok(MONGODB_URI, 'Set MONGODB_URI to a replica-set connection string.');

const sockets = new Set();
let connections = 0, subscriptions = 0, nextId = 0, highWater = 0;
const authHeaders = { authorization: 'Bearer local-test-token' };
const signer = new Pusher({ appId: '123', key: 'fixture-key', secret: 'fixture-secret', cluster: 'ap1' });
const events = [];
let apiServer, dev, browser, stopStream;

try {
  await mongoose.connect(MONGODB_URI, { dbName: 'week5_e2e_' + randomUUID(), serverSelectionTimeoutMS: 3000 });
  stopStream = await watchMessages(async (channel, event, data) => {
    events.push(data._id);
    for (const socket of sockets) {
      if (socket.channel === channel) socket.route.send(JSON.stringify({ event, channel, data: JSON.stringify(data) }));
    }
  });
  apiServer = createApp({
    verifyToken: async (token) => {
      assert.equal(token, 'local-test-token');
      return { uid: 'fixture-user', name: 'Mai' };
    },
    authorizeChannel: (id, channel) => signer.authorizeChannel(id, channel),
  }).listen(0, '127.0.0.1');
  await once(apiServer, 'listening');
  process.env.PORT = String(apiServer.address().port);
  process.env.VITE_PUSHER_KEY = 'fixture-key';
  process.env.VITE_PUSHER_CLUSTER = 'ap1';
  dev = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  await dev.listen();
  const port = dev.httpServer.address().port;
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(10000);
  await page.route('**/src/firebase.js*', route => route.fulfill({ contentType: 'text/javascript', body: `
    const observers = new Set();
    let account = null;
    export const auth = {};
    export function observeAuth(fn) { observers.add(fn); fn(account); return () => observers.delete(fn); }
    export async function login() {
      account = { uid: 'fixture-user', displayName: 'Mai', getIdToken: async () => 'local-test-token' };
      for (const fn of observers) fn(account);
    }
    export async function logout() { account = null; for (const fn of observers) fn(account); }
  `}));
  const packet = (event, data, channel) => JSON.stringify({ event, data: JSON.stringify(data), ...(channel ? { channel } : {}) });
  await page.routeWebSocket('wss://ws-ap1.pusher.com/**', (route) => {
    const socket = { route, channel: null };
    sockets.add(socket);
    connections++;
    highWater = Math.max(highWater, sockets.size);
    route.onClose(() => sockets.delete(socket));
    const socketId = '1.' + ++nextId;
    route.send(packet('pusher:connection_established', { socket_id: socketId, activity_timeout: 120 }));
    route.onMessage((raw) => {
      const { event, data } = JSON.parse(raw);
      if (event === 'pusher:subscribe') {
        const signature = signer.authorizeChannel(socketId, data.channel);
        assert.equal(data.auth, signature.auth);
        socket.channel = data.channel;
        subscriptions++;
        route.send(packet('pusher_internal:subscription_succeeded', {}, socket.channel));
      }
      if (event === 'pusher:unsubscribe') socket.channel = null;
      if (event === 'pusher:ping') route.send(packet('pusher:pong', {}));
    });
  });

  const base = 'http://127.0.0.1:' + port;
  const externalPost = async (room, text) => {
    const response = await fetch('http://127.0.0.1:' + process.env.PORT + '/api/rooms/' + room + '/messages', {
      method: 'POST', headers: { ...authHeaders, 'content-type': 'application/json' }, body: JSON.stringify({text}),
    });
    assert.equal(response.status, 201);
    return response.json();
  };
  await externalPost('community-appeal', 'Tin cũ của Community Appeal Hub');
  await page.goto(base);
  await page.getByRole('button', {name:'Đăng nhập với Google'}).click();
  await page.getByText('Tin cũ của Community Appeal Hub', {exact:true}).waitFor();
  assert.equal(sockets.size, 1);
  const before = connections;
  const textbox = page.getByRole('textbox', { name: 'Tin nhắn' });
  for (let index = 1; index <= 24; index++) {
    const text = 'Tin nhắn ' + index + ' / 24';
    await textbox.fill(text);
    await textbox.press('Enter');
    await page.getByText(text, {exact:true}).waitFor();
  }
  const pushed = await externalPost('community-appeal', 'Tin nhận qua WebSocket');
  await page.getByText('Tin nhận qua WebSocket', {exact:true}).waitFor();
  assert.ok(events.includes(pushed._id));
  assert.equal(connections, before);
  assert.equal(sockets.size, 1);
  assert.equal(await page.getByRole('log').locator('li').count(), 26);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);

  const drawer = page.getByRole('button', { name: 'Phòng', exact: true });
  assert.equal(await drawer.getAttribute('aria-expanded'), 'false');
  await page.setViewportSize({ width: 600, height: 844 });
  await drawer.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Hẹn Hò Nhưng Không Yêu' }).waitFor();
  await page.setViewportSize({ width: 599, height: 844 });
  await drawer.waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await drawer.click();
  assert.equal(await drawer.getAttribute('aria-expanded'), 'true');
  const bounds = await drawer.boundingBox();
  assert.ok(bounds.width >= 44 && bounds.height >= 44);
  await page.keyboard.press('Escape');
  assert.equal(await drawer.getAttribute('aria-expanded'), 'false');
  await drawer.click();
  await page.getByRole('log').evaluate((element) => { element.scrollTop = element.scrollHeight; });
  if (process.env.HW_SCREENSHOT) await page.screenshot({ path: process.env.HW_SCREENSHOT });
  await page.getByRole('button', { name: 'Hẹn Hò Nhưng Không Yêu' }).click();
  assert.equal(await drawer.getAttribute('aria-expanded'), 'false');
  await page.getByRole('heading', {name:'Hẹn Hò Nhưng Không Yêu'}).waitFor();
  await page.getByText('Trực tuyến', {exact:true}).waitFor();
  await externalPost('community-appeal', 'Tin phòng cũ');
  await externalPost('hen-ho', 'Tin phòng mới');
  await page.getByText('Tin phòng mới', {exact:true}).waitFor();
  assert.equal(await page.getByText('Tin phòng cũ', {exact:true}).count(), 0);

  await drawer.click();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.getByRole('button', {name:'Đăng nhập với Google'}).waitFor();
  for (let i = 0; i < 30 && sockets.size; i++) await new Promise(resolve => setTimeout(resolve, 25));
  assert.equal(sockets.size, 0);
  assert.equal(highWater, 1);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ messagesSent: 24, extraConnectionsDuringMessages: 0, maxActiveSockets: highWater, subscriptions, connections, socketsAfterLogout: 0, errors }, null, 2));
} finally {
  await browser?.close();
  await dev?.close();
  if (apiServer?.listening) await new Promise(resolve => apiServer.close(resolve));
  await stopStream?.();
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
