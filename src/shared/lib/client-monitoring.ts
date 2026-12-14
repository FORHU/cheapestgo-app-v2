import { env } from './env';
import { DEPLOYMENT_BRAND_NAME } from './brand';

const surface = DEPLOYMENT_BRAND_NAME === 'AirangGo' ? 'airanggo' : 'cheapestgo';

const ids = new WeakMap<object, string>();
export function correlatedError<T extends Error>(error: T, response: Response): T {
    const id = response.headers?.get('x-request-id');
    if (id) ids.set(error, id);
    return error;
}

export function installMonitoring(browser: Window, sample = Math.random) {
    const fetch = browser.fetch.bind(browser);
    const api = new URL(env.NEXT_PUBLIC_API_URL, browser.location.href);
    const endpoint = api.href.replace(/\/$/, '') + '/client-events';
    const newId = () => browser.crypto?.randomUUID?.();
    const workflows = new Map<string, { id: string; inCheckout: boolean }>();
    function workflow(path: string, requestId: string) {
        const match = /^\/(hotels|flights|golf)\/(.+)$/.exec(path);
        if (!match) return;
        const [, product, action] = match;
        const key = 'cg.workflow.' + product;
        let state = workflows.get(product);
        if (!state) {
            try { state = JSON.parse(browser.sessionStorage.getItem(key) ?? 'null'); } catch { /* Storage can be disabled. */ }
        }
        if (!state || (state.inCheckout && /^search(?:\/|$)/.test(action))) state = { id: requestId, inCheckout: false };
        if (/^(prebook|revalidate|book|create-payment|confirm|bookings)(?:\/|$)/.test(action)) state.inCheckout = true;
        workflows.set(product, state);
        try { browser.sessionStorage.setItem(key, JSON.stringify(state)); } catch { /* Keep the tab-local fallback. */ }
        return state.id;
    }
    let nextReport = 0;
    function report(kind: string, requestId?: string) {
        try {
            const id = requestId ?? newId();
            if (!id || Date.now() < nextReport || sample() >= 0.1) return;
            nextReport = Date.now() + 5000;
            void fetch(endpoint, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
                keepalive: true, headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ surface, kind, requestId: id }) }).catch(() => {});
        } catch { /* Telemetry is best effort. */ }
    }
    const original = browser.fetch;
    browser.fetch = async (input, init) => {
        let id: string | undefined;
        try {
            const url = new URL(input instanceof Request ? input.url : String(input), browser.location.href);
            if (url.origin === api.origin && url.pathname.startsWith(api.pathname.replace(/\/$/, '') + '/') && url.href !== endpoint) {
                id = newId();
                if (id) {
                    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
                    headers.set('X-Request-ID', id);
                    const flow = workflow(url.pathname.slice(api.pathname.replace(/\/$/, '').length), id);
                    if (flow) headers.set('X-Workflow-ID', flow);
                    init = { ...init, headers };
                }
            }
        } catch { /* Preserve native fetch behavior for unsupported inputs. */ }
        try {
            const res = await fetch(input, init);
            if (id && !res.ok) report('http', id);
            return res;
        } catch (error) {
            if (id && error instanceof Error && error.name !== 'AbortError') {
                ids.set(error, id);
                report('network', id);
            }
            throw error;
        }
    };
    const exception = (e: ErrorEvent) => report('exception', ids.get(e.error));
    const rejection = (e: PromiseRejectionEvent) => report('rejection', ids.get(e.reason));
    browser.addEventListener('error', exception);
    browser.addEventListener('unhandledrejection', rejection);
    return () => {
        browser.fetch = original;
        browser.removeEventListener('error', exception);
        browser.removeEventListener('unhandledrejection', rejection);
    };
}
