import express from 'express';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { isRoom, roomChannel, roomIds, rooms, textLimit } from '../shared/rooms.js';
import { verifyFirebaseToken } from './auth.js';
import { Message, toMessage } from './message.js';

export function createApp({ verifyToken, authorizeChannel }) {
  const app = express();
  const authenticate = verifyFirebaseToken(verifyToken);

  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_request, response) => {
    const connected = mongoose.connection.readyState === 1;
    response.status(connected ? 200 : 503).json({ status: connected ? 'ok' : 'unavailable' });
  });
  app.get('/api/rooms', authenticate, (_request, response) => response.json(rooms));

  app.post('/api/pusher/auth', authenticate, express.urlencoded({ extended: false, limit: '2kb' }), (request, response) => {
    const { socket_id, channel_name } = request.body ?? {};
    if (typeof socket_id !== 'string' || !/^\d{1,32}\.\d{1,32}$/.test(socket_id)) {
      return response.status(400).json({ error: 'Socket không hợp lệ.' });
    }
    if (!roomIds.some((id) => roomChannel(id) === channel_name)) {
      return response.status(403).json({ error: 'Kênh không được cấp quyền.' });
    }
    response.json(authorizeChannel(socket_id, channel_name));
  });

  const messages = app.route('/api/rooms/:roomId/messages');
  messages.all(authenticate, (request, response, next) => {
    if (!isRoom(request.params.roomId)) return response.status(404).json({ error: 'Không tìm thấy phòng.' });
    next();
  });

  messages.get(async (request, response) => {
    const history = await Message.find({ roomId: request.params.roomId })
      .sort({ createdAt: -1, _id: -1 }).limit(100).lean();
    response.json(history.reverse().map(toMessage));
  });

  messages.post(express.json({ limit: '4kb' }), async (request, response) => {
    const text = typeof request.body?.text === 'string' ? request.body.text.trim() : '';
    if (!text || text.length > textLimit) {
      return response.status(400).json({ error: 'Tin nhắn phải dài từ 1 đến 500 ký tự.' });
    }
    const { uid, name, moderator } = request.account;
    const senderName = typeof name === 'string' ? name.trim().slice(0, 120) : '';
    const message = await Message.create({
      roomId: request.params.roomId,
      senderUid: uid,
      senderName: senderName || 'Thành viên',
      role: moderator === true ? 'moderator' : 'member',
      text,
    });
    response.status(201).json(toMessage(message));
  });

  app.use('/api', (_request, response) => response.status(404).json({ error: 'Không tìm thấy API.' }));
  app.use(express.static(fileURLToPath(new URL('../dist/', import.meta.url))));

  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error.status === 400 || error.status === 413) {
      return response.status(error.status).json({ error: 'Dữ liệu yêu cầu không hợp lệ.' });
    }
    console.error('Chat API failure:', error.code ?? error.name);
    response.status(503).json({ error: 'Dịch vụ tạm thời không khả dụng.' });
  });
  return app;
}
