import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test } from "vitest";

import { ok, route, testNetwork } from "@/hooks/__tests__/helpers";
import type { Me } from "@/hooks/useMe";
import { ME_KEY } from "@/lib/api/me";
import { LapseBanner } from "../LapseBanner";
import { meFor, renderInApp } from "./helpers";
import { InRouter, routerFake } from "./router";

const network = testNetwork();
afterEach(() => {
	document.body.innerHTML = "";
});

const TEXT = "Premium ended, so 2 Goals are locked. Choose which 3 stay editable.";
const lapsed = (
	goals: Me["goals"] = { lockedCount: 2, needsChoice: true },
	limit: number | null = 3,
): Me => ({
	...meFor("u1"),
	goals,
	capabilities: { "goals.active.max": { allowed: true, reason: "ok", limit } },
});

function show(me: Me, pathname = "/transactions") {
	const reads = route(network, "get", "/api/me", () => ok(me));
	const router = routerFake();
	const view = renderInApp(
		<InRouter
			pathname={pathname}
			router={router}
		>
			<LapseBanner className="mt-1" />
		</InRouter>,
	);
	return { ...view, router, reads };
}
/** `/api/me` has answered, so a banner that is to show does. */
const answered = ({ queryClient }: ReturnType<typeof show>) =>
	waitFor(() => expect(queryClient.getQueryData(ME_KEY)).toBeDefined());

test("Premium ended and no choice was made: how many are locked, and Choose leads to the dialog", async () => {
	const { router } = show(lapsed());
	expect(await screen.findByText(TEXT)).toBeVisible();
	const banner = screen.getByRole("status");
	expect(banner).toHaveClass("bg-soft", "mt-1");
	await userEvent.setup().click(screen.getByRole("button", { name: "Choose" }));
	expect(router.push).toHaveBeenCalledExactlyOnceWith("/goals?choose=1");
	expect(screen.queryByRole("button", { name: "Upgrade" })).toBeNull();
});

test("one locked Goal", async () => {
	show(lapsed({ lockedCount: 1, needsChoice: true }));
	expect(
		await screen.findByText(
			"Premium ended, so 1 Goal is locked. Choose which 3 stay editable.",
		),
	).toBeVisible();
});

test.each([
	["on /goals, which has its own", lapsed(), "/goals"],
	["after a choice", lapsed({ lockedCount: 2, needsChoice: false }), "/dashboard"],
	["before onboarding", lapsed(null), "/dashboard"],
	["with no limit", lapsed(undefined, null), "/dashboard"],
	["with no limit answered", { ...lapsed(), capabilities: {} }, "/dashboard"],
])("nothing shows %s", async (_name, me, pathname) => {
	const view = show(me, pathname);
	await answered(view);
	expect(screen.queryByRole("status")).toBeNull();
	expect(screen.queryByRole("button")).toBeNull();
});

test("a page whose path only starts like /goals has it", async () => {
	show(lapsed(), "/goals-archive");
	expect(await screen.findByText(TEXT)).toBeVisible();
});

test("it goes once the next answer needs no choice", async () => {
	const { queryClient } = show(lapsed());
	await screen.findByText(TEXT);
	act(() =>
		queryClient.setQueryData(
			ME_KEY,
			lapsed({ lockedCount: 2, needsChoice: false }),
		),
	);
	await waitFor(() => expect(screen.queryByText(TEXT)).toBeNull());
});
