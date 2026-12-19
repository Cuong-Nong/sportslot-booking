import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';

export type DatabaseStatus = 'up' | 'down';
export type RedisStatus = 'up' | 'disabled' | 'down';

export interface DatabaseProbe {
  status: DatabaseStatus;
  latencyMs: number;
  error?: string;
}

export interface RedisProbe {
  status: RedisStatus;
  latencyMs: number;
  error?: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  serverTime: string;
  database: DatabaseStatus;
  redis: RedisStatus;
  services: {
    database: DatabaseProbe;
    redis: RedisProbe;
  };
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor placeholder — gắn Bearer Access Token ở Tuần 4 (Auth)
apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  // TODO (Tuần 4): Đọc access_token từ AuthStore và gắn header Authorization: Bearer <token>
  return config;
});

// Response interceptor placeholder — xử lý xoay vòng Refresh Token khi gặp 401 ở Tuần 4 (Auth)
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    // TODO (Tuần 4): Khi status === 401, gọi POST /auth/refresh một lần và retry request gốc
    return Promise.reject(error);
  },
);

export async function fetchHealthStatus(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>('/health', {
    validateStatus: (status) => status === 200 || status === 503,
  });
  return response.data;
}
