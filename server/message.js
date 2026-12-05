import mongoose from 'mongoose';
import { roomIds, textLimit } from '../shared/rooms.js';

const schema = new mongoose.Schema({
  roomId: { type: String, required: true, enum: roomIds },
  senderUid: { type: String, required: true, maxlength: 128 },
  senderName: { type: String, required: true, trim: true, maxlength: 120 },
  role: { type: String, required: true, enum: ['member', 'moderator'] },
  text: { type: String, required: true, trim: true, maxlength: textLimit },
}, { timestamps: true, bufferCommands: false, versionKey: false });

schema.index({ roomId: 1, createdAt: -1, _id: -1 });

export const Message = mongoose.model('Message', schema);

export function toMessage({ _id, roomId, senderUid, senderName, role, text, createdAt }) {
  return { _id: _id.toString(), roomId, senderUid, senderName, role, text, createdAt };
}
