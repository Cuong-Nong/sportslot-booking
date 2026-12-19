import { io, Socket } from 'socket.io-client';

export const SOCKET_BASE_URL =
  import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';

export const SCHEDULE_NAMESPACE = '/schedule';

let scheduleSocketInstance: Socket | null = null;

/**
 * Khung kết nối Socket.IO namespace /schedule bám sát docs/04-realtime-events.md.
 * Chưa tự động kết nối và chưa gắn handler nghiệp vụ (sẽ kích hoạt ở Tuần 5).
 */
export function getScheduleSocket(): Socket {
  if (!scheduleSocketInstance) {
    scheduleSocketInstance = io(`${SOCKET_BASE_URL}${SCHEDULE_NAMESPACE}`, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      autoConnect: false,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      randomizationFactor: 0.3,
      auth: () => ({
        // TODO (Tuần 4/5): Truyền JWT access_token nếu người dùng đã đăng nhập
        token: undefined,
      }),
    });
  }

  return scheduleSocketInstance;
}
