import { useDebouncer } from "@tanstack/react-pacer";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { useOnline } from "@/hooks/useOnline";
import { QUERY_ROOTS } from "@/lib/api/query-keys";
import type { LayoutWriteAnswer } from "@/lib/dashboard/answers";
import type { DashboardView } from "@/lib/dashboard/views";
import { MAX_VIEWS_PER_REQUEST } from "@/lib/dashboard/views";
import { layoutKeys } from "../lib/keys";
import { layoutOptions } from "../lib/queries";
import { inRequests, putViews, SAVE_WAIT_MS } from "../lib/save";
import type { Sent, ScreenView } from "../lib/viewState";

/** The page's copy of the stored views, after an answer: what the page starts from the next
 * time it opens. */
const keepViews = (
	queryClient: ReturnType<typeof useQueryClient>,
	views: readonly DashboardView[],
) => queryClient.setQueryData(layoutKeys.views(), { views: [...views] });

export type UseSaveViewsOptions = {
	/** The views to send: those on screen that the server is not known to hold (`pendingViews`). */
	pending: readonly ScreenView[];
	/** A send was answered: the views it carried and what the server did with each. */
	onSaved: (sent: readonly Sent[], answer: LayoutWriteAnswer) => void;
	/** A send failed: the views read again, or `null` when that read failed too. */
	onFailed: (stored: readonly DashboardView[] | null) => void;
};

/**
 * Saves the Dashboard's views (BR-F08-22, D-641, D-665): the views that changed are sent to
 * `PUT /api/layout` one second after the last change, at most 10 to a request. While a send is on
 * its way a change waits for its answer and goes in the next send. With no connection a due send
 * waits for it and goes when it returns. A send that fails, whatever the reason, reads the views
 * again, and the page shows them. When the page is hidden or closed, or the user goes to another
 * page, a waiting send goes at once with `keepalive`; the answer of the one sent on the way out
 * of the page is never read, and one sent on leaving for another page only updates what the page
 * shows next time. What is stored after each answer is kept as the page's copy of the views.
 */
export function useSaveViews({
	pending,
	onSaved,
	onFailed,
}: Readonly<UseSaveViewsOptions>) {
	const queryClient = useQueryClient();
	const online = useOnline();
	// One send at a time: a change that comes during one waits for its answer.
	const busy = useRef(false);
	// A send came due with no connection and waits for it.
	const held = useRef(false);
	// The versions the send on its way carries: leaving does not send them a second time.
	const flying = useRef<readonly Sent[]>([]);

	const mutation = useMutation({
		mutationKey: [QUERY_ROOTS.layout, "save"],
		// Offline a send is held by this hook, never paused by the query client.
		networkMode: "always",
		mutationFn: (views: readonly ScreenView[]) => putViews(views),
	});

	// How many sends were answered, so the page looks again for changes made meanwhile.
	const [answered, setAnswered] = useState(0);

	const send = async () => {
		if (busy.current || pending.length === 0) return;
		if (!online) {
			held.current = true;
			return;
		}
		const sent = pending.slice(0, MAX_VIEWS_PER_REQUEST);
		busy.current = true;
		flying.current = sent.map(({ id, changedAt }) => ({ id, changedAt }));
		try {
			const answer = await mutation.mutateAsync(sent);
			keepViews(queryClient, answer.views);
			onSaved(
				sent.map(({ id, changedAt }) => ({ id, changedAt })),
				answer,
			);
			setAnswered((count) => count + 1);
		} catch {
			try {
				const read = await queryClient.fetchQuery({
					...layoutOptions(),
					staleTime: 0,
				});
				onFailed(read.views);
			} catch {
				onFailed(null);
			}
		} finally {
			busy.current = false;
			flying.current = [];
		}
	};
	const debouncer = useDebouncer(send, { wait: SAVE_WAIT_MS });

	// Each new set of changes starts the wait again.
	const changes = pending.map((view) => `${view.id}@${view.changedAt}`).join();
	useEffect(() => {
		if (changes) debouncer.maybeExecute();
	}, [changes, debouncer]);

	// Whatever changed while a send was on its way, and any views beyond the 10, go next.
	useEffect(() => {
		if (answered > 0) debouncer.maybeExecute();
	}, [answered, debouncer]);

	// The connection came back: what was due goes now.
	useEffect(() => {
		if (!online || !held.current) return;
		held.current = false;
		debouncer.maybeExecute();
		debouncer.flush();
	}, [online, debouncer]);

	// Leaving: a waiting send goes at once and finishes without the page.
	const leaving = useRef({ pending, online });
	useEffect(() => {
		leaving.current = { pending, online };
	});
	useEffect(() => {
		const goOut = (readAnswer: boolean) => {
			const { pending: unsent, online: connected } = leaving.current;
			if (!connected) return;
			debouncer.cancel();
			// A send on its way is not sent twice (BR-F08-22): only what it does not carry.
			const waiting = unsent.filter(
				(view) =>
					!flying.current.some(
						(each) =>
							each.id === view.id && each.changedAt === view.changedAt,
					),
			);
			for (const views of inRequests(waiting)) {
				putViews(views, { keepalive: true })
					.then((answer) => {
						if (readAnswer) keepViews(queryClient, answer.views);
					})
					.catch(() => undefined);
			}
		};
		const onPageHide = () => goOut(false);
		window.addEventListener("pagehide", onPageHide);
		return () => {
			window.removeEventListener("pagehide", onPageHide);
			goOut(true);
		};
	}, [debouncer, queryClient]);
}
