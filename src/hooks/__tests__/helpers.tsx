import { onlineManager, QueryObserver } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse, type JsonBodyType } from "msw";
import { type SetupServer, setupServer } from "msw/node";
import {
	PathnameContext,
	SearchParamsContext,
} from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { type ReactNode, useEffect, useMemo, useSyncExternalStore } from "react";
import { afterAll, afterEach, beforeAll, expect, vi } from "vitest";

import { AppProviders } from "@/components/app/AppProviders";
import { resetUnsavedChoices } from "@/hooks/useStoredChoice";
import { createQueryClient } from "@/lib/api/query-client";

/**
 * The faked network for one test file: it listens before the file's tests, fails a request no
 * handler answers, and drops each test's handlers after it, and its spies too with
 * `restoreMocks`. Call it once, at the top of the file.
 */
export function testNetwork({ restoreMocks = false } = {}): SetupServer {
	const network = setupServer();
	beforeAll(() => network.listen({ onUnhandledFrame: "error" }));
	afterEach(() => {
		network.resetHandlers();
		if (restoreMocks) vi.restoreAllMocks();
	});
	afterAll(() => network.close());
	return network;
}

export const url = (path: string) =>
	new URL(path, window.location.origin).toString();

/** A request as a handler saw it. */
export type Seen = {
	method: string;
	path: string;
	headers: Headers;
	body: unknown;
};

/** Answers every `method` request to `path` with `respond`, and records each one. */
export function route(
	network: SetupServer,
	method: "get" | "post" | "put" | "patch" | "delete",
	path: string,
	respond: (request: Seen, index: number) => Response | Promise<Response>,
) {
	const seen: Seen[] = [];
	network.use(
		http[method](url(path), async ({ request }) => {
			const address = new URL(request.url);
			const text = method === "get" ? "" : await request.text();
			const entry: Seen = {
				method: request.method,
				path: `${address.pathname}${address.search}`,
				headers: request.headers,
				body: text === "" ? undefined : (JSON.parse(text) as unknown),
			};
			seen.push(entry);
			return respond(entry, seen.length - 1);
		}),
	);
	return seen;
}

/** The API's success envelope. */
export const ok = (data: JsonBodyType, status = 200) =>
	HttpResponse.json({ data }, { status });

/** The API's error envelope (API-9). */
export const refuse = (
	status: number,
	code: string,
	extra: {
		message?: string;
		fields?: Record<string, string>;
		details?: unknown;
	} = {},
) =>
	HttpResponse.json(
		{ error: { code, message: extra.message ?? "m", requestId: "r", ...extra } },
		{ status },
	);

/** The app's client, with its defaults, except that queries never retry, so a test sees each
 * answer once. `setDefaultOptions` replaces every default, so the others are kept by hand. */
export function testClient() {
	const queryClient = createQueryClient();
	const defaults = queryClient.getDefaultOptions();
	queryClient.setDefaultOptions({
		...defaults,
		queries: { ...defaults.queries, retry: false },
	});
	return queryClient;
}

/** Renders a hook inside the app's providers with a fresh client. */
export function renderHookInApp<Props, Result>(
	hook: (props: Props) => Result,
	options: {
		initialProps?: Props;
		queryClient?: ReturnType<typeof testClient>;
	} = {},
) {
	const queryClient = options.queryClient ?? testClient();
	const wrapper = ({ children }: { children: ReactNode }) => (
		<AppProviders
			navigate={vi.fn()}
			queryClient={queryClient}
		>
			{children}
		</AppProviders>
	);
	const view = renderHook(hook, {
		wrapper,
		...(options.initialProps === undefined ?
			{}
		:	{ initialProps: options.initialProps }),
	});
	return { ...view, queryClient };
}

/** A history call the page made. */
export type HistoryCall = { mode: "push" | "replace"; href: string };

/**
 * Next's router seam for URL state: the search params and pathname contexts that
 * `useSearchParams` and `usePathname` read, and the browser's history calls, which Next
 * follows (its docs, "Using the native History API"). The history calls are recorded and
 * update the contexts, as Next's router would, without loading a page. `window.location`
 * follows each call at once, as a browser's does.
 *
 * `pathname` is the page's path; each feature's helpers give it their own by default.
 *
 * With `late`, the history calls are heard only from the harness's own effect on, as in the
 * app: Next's router patches the history API in an effect of its own component, which runs
 * after the effects of the page inside it (`next/dist/client/components/app-router.js`).
 *
 * With `lag`, the router takes a call in only when `flush` runs, as Next's does a render later:
 * until then the page renders with the URL as it was, while `window.location` already moved.
 */
export function urlHarness(
	start: string,
	pathname: string,
	{ late = false, lag = false }: { late?: boolean; lag?: boolean } = {},
) {
	const calls: HistoryCall[] = [];
	let search = start;
	let pending: string | null = null;
	const listeners = new Set<() => void>();
	const subscribe = (listener: () => void) => {
		listeners.add(listener);
		return () => {
			listeners.delete(listener);
		};
	};
	const read = () => search;
	const notify = () => {
		for (const listener of listeners) listener();
	};
	// The browser's own history, which moves `window.location` in jsdom.
	const replace = History.prototype.replaceState.bind(window.history);
	replace(null, "", `${pathname}${start}`);
	const record =
		(mode: HistoryCall["mode"]) =>
		(_state: unknown, _unused: string, href?: string | URL | null) => {
			const text = String(href);
			calls.push({ mode, href: text });
			replace(null, "", text);
			const next = new URL(text, window.location.origin).search;
			if (lag) {
				pending = next;
				return;
			}
			search = next;
			notify();
		};
	const listen = () => {
		vi.spyOn(window.history, "pushState").mockImplementation(record("push"));
		vi.spyOn(window.history, "replaceState").mockImplementation(
			record("replace"),
		);
	};
	if (!late) listen();

	/** Lets the router take in the last history call, with `lag`. */
	const flush = () => {
		if (pending === null) return;
		search = pending;
		pending = null;
		notify();
	};

	function Url({ children }: { children: ReactNode }) {
		useEffect(() => {
			if (late) listen();
		}, []);
		const current = useSyncExternalStore(subscribe, read, read);
		const params = useMemo(() => new URLSearchParams(current), [current]);
		return (
			<PathnameContext value={pathname}>
				<SearchParamsContext value={params}>{children}</SearchParamsContext>
			</PathnameContext>
		);
	}

	return { calls, Url, flush };
}

/** Waits until a mutation's rendered state shows it ended: its promise settles before React
 * renders the new status. */
export async function settled(result: { current: { status: string } }) {
	await waitFor(() =>
		expect(["success", "error"]).toContain(result.current.status),
	);
}

/** Puts `data` under `queryKey` and watches it like a mounted page, counting the fetches it
 * makes from now on. Call the answer's `stop` when done. */
export function watched(
	queryClient: ReturnType<typeof testClient>,
	queryKey: readonly unknown[],
	data: unknown,
	fetchWith: () => Promise<unknown> = async () => ({ refetched: true }),
) {
	let fetches = 0;
	queryClient.setQueryData(queryKey, data);
	const observer = new QueryObserver(queryClient, {
		queryKey,
		queryFn: () => {
			fetches += 1;
			return fetchWith();
		},
		staleTime: Infinity,
	});
	const stop = observer.subscribe(() => {});
	return { stop, fetches: () => fetches };
}

/** The browser goes offline for TanStack Query until `online` is called. */
export function offline() {
	onlineManager.setOnline(false);
	return () => onlineManager.setOnline(true);
}

/** A window's width: jsdom has no `matchMedia`, which a page reads as a narrow window. `wide`
 * is 768 px up, where Table is offered; `docked` is 1180 px up, where a page's panel docks
 * beside its list and Up and Down select. */
export function media({ wide = false, docked = false }) {
	window.matchMedia = vi.fn((query: string) => ({
		matches:
			(wide && query === "(min-width: 48rem)")
			|| (docked && query === "(min-width: 1180px)"),
		media: query,
		addEventListener: () => {},
		removeEventListener: () => {},
	})) as unknown as typeof window.matchMedia;
}

/** Clears what one page test leaves for the next: the view cookies, the network's handlers,
 * TanStack Query's online flag, fake timers, spies, unsaved choices, local storage and the
 * faked `matchMedia`. */
export function resetPageTest(network: SetupServer, viewCookie: string) {
	for (const name of [viewCookie, "daybook_wide"]) {
		document.cookie = `${name}=; Max-Age=0; Path=/`;
	}
	network.resetHandlers();
	onlineManager.setOnline(true);
	vi.useRealTimers();
	vi.restoreAllMocks();
	resetUnsavedChoices();
	window.localStorage.clear();
	// @ts-expect-error jsdom has none; some tests set one.
	delete window.matchMedia;
}

/** Lets the page finish looking for lost focus after a dialog closed (`useLostFocus`), so that
 * look cannot place the focus for the step a test is about. */
export const focusSettled = () =>
	act(async () => {
		for (let frame = 0; frame < 10; frame++)
			await new Promise((resolve) => requestAnimationFrame(resolve));
	});
