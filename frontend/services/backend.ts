// An internal provider namespace, never a remote server address.
export const BACKEND_MODE = 'portfolio';
export const BACKEND_URL = '';
export const API_URL = '/api';
export const buildWebSocketUrl = () => { throw new Error('Portfolio uses Local Event Bus, not WebSocket'); };
