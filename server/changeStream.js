import { setTimeout as delay } from 'node:timers/promises';
import { Message, toMessage } from './message.js';
import { isRoom, messageEvent, roomChannel, roomIds } from '../shared/rooms.js';

export async function watchMessages(publish) {
  await Message.init();
  const topology = await Message.db.db.admin().command({ hello: 1 });
  if ((!topology.setName && topology.msg !== 'isdbgrid') || !topology.operationTime) {
    throw new Error('A MongoDB replica set or sharded cluster is required.');
  }

  const controller = new AbortController();
  let stream;
  let checkpoint;
  const run = (async () => {
    let backoff = 250;
    while (!controller.signal.aborted) {
      stream = Message.watch(
        [{ $match: { operationType: 'insert', 'fullDocument.roomId': { $in: roomIds } } }],
        checkpoint ? { resumeAfter: checkpoint } : { startAtOperationTime: topology.operationTime },
      );
      try {
        while (!controller.signal.aborted) {
          const event = await stream.next();
          if (controller.signal.aborted) break;
          const { fullDocument } = event;
          if (isRoom(fullDocument.roomId)) {
            await publish(roomChannel(fullDocument.roomId), messageEvent, toMessage(fullDocument));
          }
          checkpoint = event._id;
          backoff = 250;
        }
      } catch (error) {
        if (!controller.signal.aborted) console.error('Change stream retry:', error.code ?? error.name);
      } finally {
        await stream.close().catch(() => {});
      }
      if (!controller.signal.aborted) {
        await delay(backoff, undefined, { signal: controller.signal }).catch((error) => {
          if (error.name !== 'AbortError') throw error;
        });
        backoff = Math.min(backoff * 2, 5000);
      }
    }
  })();

  return async () => {
    controller.abort();
    await stream?.close().catch(() => {});
    await run;
  };
}
