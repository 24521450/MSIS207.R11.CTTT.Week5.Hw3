export const rooms = [
  { id: 'nasa', name: 'NASA' },
  { id: 'esports-tribunal', name: 'Esports Tribunal' },
  { id: 'notNasa', name: 'Not NASA' },
];

export const roomIds = rooms.map(({ id }) => id);
export const isRoom = (id) => roomIds.includes(id);
export const roomChannel = (id) => 'private-room-' + id;
export const messageEvent = 'chat-message';
export const textLimit = 500;
