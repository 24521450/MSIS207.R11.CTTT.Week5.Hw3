import { StrictMode, useEffect, useRef, useState } from 'react';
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
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerToggle = useRef(null);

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
    <main className="chat-shell"><div className="layout">
      <aside className="sidebar" onKeyDown={(event) => { if (event.key === 'Escape') { setDrawerOpen(false); drawerToggle.current?.focus(); } }}>
                <div className="sidebar-heading">
          <h1>Phòng chat</h1>
          {user && <button type="button" ref={drawerToggle} className="drawer-toggle secondary"
            aria-controls="room-drawer" aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(!drawerOpen)}>Phòng</button>}
        </div>
        {user && <div className="drawer" id="room-drawer" data-open={drawerOpen}>
          <nav aria-label="Danh sách phòng">
            {rooms.map((item) => (
              <button type="button" key={item.id} aria-pressed={item.id === room.id} onClick={() => { setRoom(item); setDrawerOpen(false); if (drawerToggle.current?.offsetParent) drawerToggle.current?.focus(); }}>
                <span aria-hidden="true">#</span> {item.name}
              </button>
            ))}
          </nav>
          <footer>
            <p>{user.displayName || 'Thành viên'}</p>
            <button type="button" className="secondary" disabled={pending} onClick={() => authenticate(logout)}>Đăng xuất</button>
          </footer>
          {error && <p role="alert">{error}</p>}
        </div>}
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
    </div></main>
  );
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
