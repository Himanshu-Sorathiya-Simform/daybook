"use client";

import { useHotkeys } from "@tanstack/react-hotkeys";
import { useRouter } from "next/navigation";

/** The pages `G` then a letter opens (D-675): only the ones that are built. */
const PAGES = [
	{ key: "D", href: "/dashboard", name: "Go to Dashboard" },
	{ key: "T", href: "/transactions", name: "Go to Transactions" },
	{ key: "B", href: "/budgets", name: "Go to Budgets" },
	{ key: "S", href: "/subscriptions", name: "Go to Subscriptions" },
	{ key: "G", href: "/goals", name: "Go to Goals" },
] as const;

/** `G` then `D`, `T`, `B`, `S` or `G` opens a page. These are character keys, so the single-key
 * setting turns them off too. */
export function NavShortcuts() {
	const router = useRouter();
	useHotkeys(
		PAGES.map(({ key, href, name }) => ({
			hotkey: ["G", key],
			callback: () => router.push(href),
			options: { meta: { name, group: "Go to" } },
		})),
	);
	return null;
}
