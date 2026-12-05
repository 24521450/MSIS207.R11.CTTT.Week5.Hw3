import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { rooms } from '../../shared/rooms.js';
import { auth, login, logout, observeAuth } from './firebase.js';
import { Room } from './Room.jsx';
import './styles.css';

function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!auth);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [room, setRoom] = useState(rooms[0]);

  useEffect(() => {
    if (!auth) return;
    return observeAuth((account) => {
      setUser(account);
      setReady(true);
    });
  }, []);

  async function authenticate(action) {
    setError('');
    setPending(true);
    try {
      await action();
    } catch {
      setError('Không thể đổi phiên đăng nhập. Thử lại.');
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="layout">
      <aside className="sidebar">
        <h1>Phòng chat</h1>
        {user && <>
          <nav aria-label="Danh sách phòng">
            {rooms.map((item) => (
              <button type="button" key={item.id} aria-pressed={item.id === room.id} onClick={() => setRoom(item)}>
                <span aria-hidden="true">#</span> {item.name}
              </button>
            ))}
          </nav>
          <footer>
            <p>{user.displayName || 'Thành viên'}</p>
            <button type="button" className="secondary" disabled={pending} onClick={() => authenticate(logout)}>Đăng xuất</button>
          </footer>
          {error && <p role="alert">{error}</p>}
        </>}
      </aside>
      {user ? <Room key={user.uid + ':' + room.id} room={room} user={user} /> : (
        <section className="welcome" aria-labelledby="welcome-title">
          <h2 id="welcome-title">Vào phòng trò chuyện</h2>
          {!ready ? <p role="status">Đang kiểm tra phiên đăng nhập…</p> : !auth ? (
            <p>Thêm cấu hình Firebase theo README để đăng nhập.</p>
          ) : (
            <button type="button" disabled={pending} onClick={() => authenticate(login)}>
              {pending ? 'Đang đăng nhập…' : 'Đăng nhập với Google'}
            </button>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
      )}
    </main>
  );
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
