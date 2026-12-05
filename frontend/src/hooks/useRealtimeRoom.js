import { useEffect, useEffectEvent, useState } from 'react';
import Pusher from 'pusher-js';
import { messageEvent, roomChannel } from '../../../shared/rooms.js';
import { apiRequest } from '../api.js';

const key = import.meta.env.VITE_PUSHER_KEY;
const cluster = import.meta.env.VITE_PUSHER_CLUSTER;

export function useRealtimeRoom(roomId, { getToken, onMessage, onSubscribed }) {
  const [status, setStatus] = useState('connecting');
  const readToken = useEffectEvent(getToken);
  const deliver = useEffectEvent(onMessage);
  const sync = useEffectEvent(onSubscribed);

  useEffect(() => {
    if (!key || !cluster) {
      setStatus('unconfigured');
      return;
    }

    const controller = new AbortController();
    const name = roomChannel(roomId);
    const client = new Pusher(key, {
      cluster,
      forceTLS: true,
      enabledTransports: ['ws', 'wss'],
      disableStats: true,
      channelAuthorization: {
        customHandler({ socketId, channelName }, callback) {
          const body = new URLSearchParams({ socket_id: socketId, channel_name: channelName });
          apiRequest('/api/pusher/auth', readToken, {
            method: 'POST', body, signal: controller.signal,
          }).then(
            (result) => { if (!controller.signal.aborted) callback(null, result); },
            (error) => { if (!controller.signal.aborted) callback(error, null); },
          );
        },
      },
    });

    const channel = client.subscribe(name);
    channel.bind(messageEvent, (message) => {
      if (!controller.signal.aborted && message.roomId === roomId) deliver(message);
    });
    channel.bind('pusher:subscription_succeeded', () => {
      setStatus('connected');
      sync();
    });
    channel.bind('pusher:subscription_error', () => setStatus('unavailable'));
    const onStateChange = ({ current }) => {
      if (current === 'connecting') setStatus('connecting');
      if (['unavailable', 'failed', 'disconnected'].includes(current)) setStatus('unavailable');
    };
    client.connection.bind('state_change', onStateChange);

    return () => {
      controller.abort();
      channel.unbind_all();
      client.connection.unbind('state_change', onStateChange);
      // Closing the connection first avoids queuing an unsubscribe frame on a closing socket.
      client.disconnect();
      client.unsubscribe(name);
    };
  }, [roomId]);

  return status;
}
