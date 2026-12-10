import { correlatedError } from './client-monitoring';
import { env } from './env';

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown };

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { body, ...rest } = options;
    const cleanPath = path.startsWith('/api') ? path.slice(4) : path;

    const res = await fetch(`${env.NEXT_PUBLIC_API_URL}${cleanPath}`, {
        ...rest,
        credentials: 'include',
        headers: {
            'Content-Type': 'application/json',
            ...rest.headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
        const error = await res.json().catch(() => ({ message: res.statusText }));
        throw correlatedError(Object.assign(new Error(error.message ?? 'Request failed'), {
            status: res.status,
            code:   error.error,
            // The whole body, so a caller can act on what came with the refusal — the new
            // total to re-confirm, the booking a duplicate collides with.
            body:   error,
        }), res);
    }

    return res.json() as Promise<T>;
}

export const http = {
    get:    <T>(path: string, init?: RequestOptions) => request<T>(path, { ...init, method: 'GET' }),
    post:   <T>(path: string, body?: unknown, init?: RequestOptions) => request<T>(path, { ...init, method: 'POST', body }),
    put:    <T>(path: string, body?: unknown, init?: RequestOptions) => request<T>(path, { ...init, method: 'PUT', body }),
    patch:  <T>(path: string, body?: unknown, init?: RequestOptions) => request<T>(path, { ...init, method: 'PATCH', body }),
    delete: <T>(path: string, init?: RequestOptions) => request<T>(path, { ...init, method: 'DELETE' }),
};
