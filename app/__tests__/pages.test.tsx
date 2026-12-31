import { screen } from "@testing-library/react";
import type { Metadata } from "next";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { renderInApp } from "@/components/app/__tests__/helpers";
import { AUTH_MESSAGES } from "@/features/auth/lib/messages";
import * as analytics from "../(app)/analytics/page";
import * as insights from "../(app)/insights/page";
import * as investments from "../(app)/investments/page";
import * as learn from "../(app)/learn/page";
import * as reports from "../(app)/reports/page";
import * as billing from "../(app)/settings/billing/page";
import * as settings from "../(app)/settings/page";
import * as login from "../login/page";
import * as signup from "../signup/page";

/** The pages that read no data: what the browser's tab says and what each shows. */

type Plain = { default: () => ReactElement; metadata: Metadata };

// D-504, D-514
describe("a page that is not built yet", () => {
	test.each<[string, Plain]>([
		["Analytics", analytics],
		["Insights", insights],
		["Investments", investments],
		["Learn", learn],
		["Reports", reports],
		["Settings", settings],
		["Billing", billing],
	])("%s has its name in the tab and on the page", (name, page) => {
		expect(page.metadata).toEqual({ title: name });
		renderInApp(<page.default />);
		expect(screen.getByRole("heading", { level: 1, name })).toBeVisible();
		expect(screen.getByText(`${name} is coming soon.`)).toBeVisible();
	});
});

// F01 section 6
describe("/signup", () => {
	test("has its title in the tab and over the form", () => {
		expect(signup.metadata).toEqual({ title: "Create your account" });
		renderInApp(<signup.default />);
		expect(
			screen.getByRole("heading", { level: 1, name: "Create your account" }),
		).toBeVisible();
		expect(screen.getByRole("textbox", { name: "Your name" })).toBeVisible();
	});
});

describe("/login", () => {
	// Placeholders only; none of these is a real credential.
	const roleUrl = (role: string) =>
		`postgresql://${role}:pw@db.example.com/neondb?sslmode=verify-full`;

	beforeEach(() => {
		for (const [name, value] of Object.entries({
			APP_ORIGIN: "http://localhost:3000",
			BETTER_AUTH_SECRET: "x".repeat(32),
			DATABASE_URL_AUTH: roleUrl("daybook_auth"),
			DATABASE_URL_RUNTIME: roleUrl("daybook_runtime"),
			DATABASE_URL_SYSTEM: roleUrl("daybook_system"),
		}))
			vi.stubEnv(name, value);
	});
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	const page = (query: Record<string, string | string[]> = {}) =>
		login.default({
			params: Promise.resolve({}),
			searchParams: Promise.resolve(query),
		});
	/** The form as the page asks for it. */
	const formOf = async (query?: Record<string, string | string[]>) =>
		((await page(query)).props as { children: ReactElement }).children.props;

	test("has its title in the tab and over the form", async () => {
		expect(login.metadata).toEqual({ title: "Log in" });
		renderInApp(await page());
		expect(
			screen.getByRole("heading", { level: 1, name: "Log in" }),
		).toBeVisible();
		expect(screen.getByRole("textbox", { name: "Email" })).toBeVisible();
		expect(screen.queryByText(AUTH_MESSAGES.expired)).toBeNull();
	});

	// BR-F01-09
	test("goes on to a safe next, and to the Dashboard without one", async () => {
		expect(await formOf({ next: "/goals?x=1" })).toEqual({
			destination: "/goals?x=1",
			expired: false,
		});
		expect(await formOf()).toEqual({
			destination: "/dashboard",
			expired: false,
		});
		expect(await formOf({ next: "https://evil.example/" })).toEqual({
			destination: "/dashboard",
			expired: false,
		});
	});

	test("only expired=1 says that the session has ended", async () => {
		renderInApp(await page({ expired: "1" }));
		expect(screen.getByText(AUTH_MESSAGES.expired)).toBeVisible();
		expect(await formOf({ expired: "0" })).toMatchObject({ expired: false });
	});
});
