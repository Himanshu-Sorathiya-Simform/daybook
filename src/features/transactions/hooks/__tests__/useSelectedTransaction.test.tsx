import { act, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, test, vi } from "vitest";

import { testNetwork } from "@/hooks/__tests__/helpers";
import { DEFAULT_LIST } from "@/lib/transactions/url";
import { idOf, page, row } from "../../lib/__tests__/fixtures";
import { useSelectedTransaction } from "../useSelectedTransaction";
import { ok, refuse, renderHookInApp, route } from "./helpers";

const network = testNetwork();
afterEach(() => {
	act(() => {
		toast.dismiss();
	});
});

const FIRST = row({ id: idOf(1), payee: "First" });
const GONE = idOf(9);

function select(id: string | null, onMissing: () => void = () => {}) {
	route(network, "get", "/api/transactions", () => ok(page({ items: [FIRST] })));
	return renderHookInApp(
		(props: { id: string | null; onMissing: () => void }) =>
			useSelectedTransaction({
				...props,
				filter: {},
				list: DEFAULT_LIST,
				currency: "INR",
			}),
		{ initialProps: { id, onMissing } },
	);
}

describe("useSelectedTransaction (BR-F03-53, BR-F03-72, D-554)", () => {
	test("nothing is selected without an id", async () => {
		const { result } = select(null);
		await act(async () => {});
		expect(result.current).toBeNull();
	});

	test("a row of the loaded pages shows without being asked for alone", async () => {
		const alone = route(network, "get", `/api/transactions/${FIRST.id}`, () =>
			ok(FIRST),
		);
		const { result } = select(FIRST.id);
		await waitFor(() =>
			expect(result.current).toMatchObject({
				state: "shown",
				row: { payee: "First" },
			}),
		);
		expect(alone).toEqual([]);
	});

	test("a row on no loaded page is asked for alone", async () => {
		const other = row({ id: idOf(5), payee: "Other" });
		route(network, "get", `/api/transactions/${other.id}`, () => ok(other));
		const { result } = select(other.id);
		expect(result.current).toMatchObject({ state: "loading" });
		await waitFor(() =>
			expect(result.current).toMatchObject({
				state: "shown",
				row: { payee: "Other" },
			}),
		);
	});

	test("a missing row clears the selection once, through the page's newest function", async () => {
		let answer: () => void = () => {};
		const seen = route(
			network,
			"get",
			`/api/transactions/${GONE}`,
			() =>
				new Promise((resolve) => {
					answer = () => resolve(refuse(404, "not_found"));
				}),
		);
		const before = vi.fn();
		const now = vi.fn();
		const { rerender } = select(GONE, before);
		await waitFor(() => expect(seen).toHaveLength(1));
		rerender({ id: GONE, onMissing: now });
		answer();
		await waitFor(() => expect(now).toHaveBeenCalledOnce());
		expect(before).not.toHaveBeenCalled();
	});
});
