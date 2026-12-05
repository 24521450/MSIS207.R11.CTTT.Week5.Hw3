import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { textLimit } from '../../shared/rooms.js';
import { apiRequest } from './api.js';
import { useRealtimeRoom } from './hooks/useRealtimeRoom.js';

const timeFormat = new Intl.DateTimeFormat('vi', { hour: '2-digit', minute: '2-digit' });
const statuses = {
  connecting: 'Đang kết nối',
  connected: 'Trực tuyến',
  unavailable: 'Mất kết nối',
  unconfigured: 'Chưa cấu hình Pusher',
};

function mergeMessages(previous, incoming) {
  const unique = new Map(previous.map((item) => [item._id, item]));
  for (const item of incoming) unique.set(item._id, item);
  return [...unique.values()].sort((left, right) =>
    left.createdAt.localeCompare(right.createdAt) || left._id.localeCompare(right._id)
  ).slice(-100);
}

export function Room({ room, user }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);
  const [readError, setReadError] = useState('');
  const [writeError, setWriteError] = useState('');
  const [loading, setLoading] = useState(false);
  const logRef = useRef(null);
  const followLatest = useRef(true);
  const historyRequest = useRef(null);
  const postRequest = useRef(null);
  const endpoint = '/api/rooms/' + room.id + '/messages';
  const getToken = () => user.getIdToken();

  useEffect(() => () => {
    historyRequest.current?.abort();
    postRequest.current?.abort();
  }, []);

  useLayoutEffect(() => {
    const log = logRef.current;
    if (followLatest.current) log.scrollTop = log.scrollHeight;
  }, [messages]);

  function rememberScroll(event) {
    const log = event.currentTarget;
    followLatest.current = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
  }

  async function loadHistory() {
    historyRequest.current?.abort();
    const controller = new AbortController();
    historyRequest.current = controller;
    setReadError('');
    setLoading(true);
    try {
      const incoming = await apiRequest(endpoint, getToken, { signal: controller.signal });
      if (!controller.signal.aborted) setMessages((current) => mergeMessages(current, incoming));
    } catch (error) {
      if (!controller.signal.aborted) setReadError(error.message);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  const status = useRealtimeRoom(room.id, {
    getToken,
    onMessage: (message) => setMessages((current) => mergeMessages(current, [message])),
    onSubscribed: loadHistory,
  });

  async function submit(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || posting || postRequest.current) return;
    const controller = new AbortController();
    postRequest.current = controller;
    setPosting(true);
    setWriteError('');
    try {
      const sent = await apiRequest(endpoint, getToken, {
        method: 'POST', body: JSON.stringify({ text }), signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setMessages((current) => mergeMessages(current, [sent]));
      setDraft('');
    } catch (error) {
      if (!controller.signal.aborted) setWriteError(error.message);
    } finally {
      postRequest.current = null;
      if (!controller.signal.aborted) setPosting(false);
    }
  }

  return (
    <section className="room" aria-labelledby="room-title">
      <header className="room-header">
        <h2 id="room-title"><span aria-hidden="true">#</span> {room.name}</h2>
        <p className={'connection ' + status} role="status">{statuses[status]}</p>
      </header>
      <div className="timeline">
        {loading && <p role="status">Đang tải lịch sử…</p>}
        {readError && <p role="alert">{readError}</p>}
        {(readError || status === 'unavailable' || status === 'unconfigured') && (
          <button type="button" className="secondary" onClick={loadHistory} disabled={loading}>Tải lịch sử</button>
        )}
        {!loading && !readError && messages.length === 0 && status === 'connected' && <p>Chưa có tin nhắn.</p>}
        <ol role="log" aria-label={'Tin nhắn phòng ' + room.name} aria-relevant="additions" tabIndex={0} ref={logRef} onScroll={rememberScroll}>
          {messages.map((message) => (
            <li key={message._id} className={message.senderUid === user.uid ? 'own' : undefined}>
              <div className="message-meta">
                <strong>{message.senderName}</strong>
                {message.role === 'moderator' && <span>Điều hành</span>}
                <time dateTime={message.createdAt}>{timeFormat.format(new Date(message.createdAt))}</time>
              </div>
              <p>{message.text}</p>
            </li>
          ))}
        </ol>
      </div>
      <form className="composer" onSubmit={submit}>
        <label htmlFor="message">Tin nhắn</label>
        <div className="compose-row">
          <input id="message" autoComplete="off" maxLength={textLimit} value={draft} readOnly={posting}
            onChange={(event) => setDraft(event.target.value)} placeholder={'Nhắn trong ' + room.name} />
          <button disabled={!draft.trim() || posting}>{posting ? 'Đang gửi…' : 'Gửi'}</button>
        </div>
        {writeError && <p role="alert">{writeError}</p>}
      </form>
    </section>
  );
}
