export const rooms = [
  { id: 'community-appeal', name: 'Community Appeal Hub' },
  { id: 'hen-ho', name: 'Hẹn Hò Nhưng Không Yêu' },
];

export const roomIds = rooms.map(({ id }) => id);
export const isRoom = (id) => roomIds.includes(id);
export const roomChannel = (id) => 'private-room-' + id;
export const messageEvent = 'chat-message';
export const textLimit = 500;
