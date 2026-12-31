// @vitest-environment node
import type { ReactElement, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { beforeEach, expect, test, vi } from "vitest";

import RootLayout, { metadata, viewport } from "../layout";

// Next's own parts: a request to read headers from, and the font its build downloads.
const request = vi.hoisted(() => ({
	headers: new Headers(),
	fonts: [] as unknown[],
}));
vi.mock("next/headers", () => ({
	headers: () => Promise.resolve(request.headers),
}));
vi.mock("next/font/google", () => ({
	Hanken_Grotesk: (options: unknown) => {
		request.fonts.push(options);
		return { variable: "font-class" };
	},
}));

beforeEach(() => {
	request.headers = new Headers();
});

const layout = async (children: ReactNode = <p>the page</p>) =>
	(await RootLayout({ children, params: Promise.resolve({}) })) as ReactElement;

/** The theme provider's settings, as the layout asks for them. */
async function themeSettings() {
	const { children: body } = (await layout()).props as { children: ReactElement };
	const { children: provider } = body.props as { children: ReactElement };
	return provider.props as Record<string, unknown>;
}

test("the page is in English, with the app's font, and holds what it is given", async () => {
	const html = renderToString(await layout());
	expect(html).toMatch(/^<html lang="en" class="font-class">/);
	expect(html).toContain("<p>the page</p>");
	expect((await layout()).props).toMatchObject({ suppressHydrationWarning: true });
});

// The rupee sign, U+20B9, is in latin-ext.
test("the font carries the rupee sign and never hides the text while it loads", () => {
	expect(request.fonts).toEqual([
		{
			subsets: ["latin", "latin-ext"],
			variable: "--font-hanken",
			display: "swap",
		},
	]);
});

test("the tab's name, alone and after a page's own", () => {
	expect(metadata).toEqual({
		title: { default: "Daybook", template: "%s · Daybook" },
		description: "Personal finance and investment dashboard",
	});
});

// BR-F02-22
test("the browser's own bar follows the device's scheme until the page runs", () => {
	expect(viewport).toEqual({
		themeColor: [
			{ media: "(prefers-color-scheme: light)", color: "#ffffff" },
			{ media: "(prefers-color-scheme: dark)", color: "#15171c" },
		],
	});
});

// BR-F02-21
test("the theme is a class, follows the device until one is chosen, and is kept on it", async () => {
	expect(await themeSettings()).toMatchObject({
		attribute: "class",
		defaultTheme: "system",
		enableSystem: true,
		disableTransitionOnChange: true,
		storageKey: "daybook.theme",
	});
});

// BR-P2-35
test("the theme's script carries the request's nonce, so the page's policy lets it run", async () => {
	request.headers = new Headers({ "x-nonce": "abc123" });
	expect(await themeSettings()).toMatchObject({ nonce: "abc123" });
	expect(renderToString(await layout())).toMatch(/<script[^>]* nonce="abc123"/);
});

test("without a nonce it has none", async () => {
	expect(await themeSettings()).not.toHaveProperty("nonce");
});
