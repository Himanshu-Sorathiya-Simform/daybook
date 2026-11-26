import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { ErrorBoundary } from "../ErrorBoundary";

afterEach(() => vi.restoreAllMocks());

/** Throws while it renders, until `fixed` says it may not. */
function Bomb({ explode }: Readonly<{ explode: boolean }>) {
	if (explode) throw new Error("boom");
	return <p>All good</p>;
}

function Harness() {
	const [explode, setExplode] = useState(true);
	return (
		<>
			<button
				type="button"
				onClick={() => setExplode(false)}
			>
				Repair
			</button>
			<ErrorBoundary
				fallback={(retry) => (
					<button
						type="button"
						onClick={retry}
					>
						Retry
					</button>
				)}
			>
				<Bomb explode={explode} />
			</ErrorBoundary>
		</>
	);
}

describe("ErrorBoundary", () => {
	test("shows its children while nothing throws", () => {
		render(
			<ErrorBoundary fallback={() => <p>Failed</p>}>
				<p>Fine</p>
			</ErrorBoundary>,
		);
		expect(screen.getByText("Fine")).toBeInTheDocument();
		expect(screen.queryByText("Failed")).not.toBeInTheDocument();
	});

	test("shows the fallback when a child throws while rendering, and the rest of the page stays", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		render(
			<>
				<p>Beside it</p>
				<ErrorBoundary fallback={() => <p>Failed</p>}>
					<Bomb explode />
				</ErrorBoundary>
			</>,
		);
		expect(screen.getByText("Failed")).toBeInTheDocument();
		expect(screen.getByText("Beside it")).toBeInTheDocument();
		expect(screen.queryByText("All good")).not.toBeInTheDocument();
	});

	test("retry draws the children again, and they show once the cause is gone", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const user = userEvent.setup();
		render(<Harness />);
		expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Repair" }));
		// Repairing alone changes nothing on screen: the boundary keeps its fallback.
		expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Retry" }));
		expect(screen.getByText("All good")).toBeInTheDocument();
		expect(
			screen.queryByRole("button", { name: "Retry" }),
		).not.toBeInTheDocument();
	});

	test("retry fails again, and shows the fallback again, while the cause is still there", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const user = userEvent.setup();
		render(
			<ErrorBoundary
				fallback={(retry) => (
					<button
						type="button"
						onClick={retry}
					>
						Retry
					</button>
				)}
			>
				<Bomb explode />
			</ErrorBoundary>,
		);
		await user.click(screen.getByRole("button", { name: "Retry" }));
		expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
	});

	test("a new resetKey draws the children again while the fallback shows", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const view = (explode: boolean, resetKey: number) => (
			<ErrorBoundary
				resetKey={resetKey}
				fallback={() => <p>Failed</p>}
			>
				<Bomb explode={explode} />
			</ErrorBoundary>
		);
		const { rerender } = render(view(true, 1));
		expect(screen.getByText("Failed")).toBeInTheDocument();
		rerender(view(false, 2));
		expect(screen.getByText("All good")).toBeInTheDocument();
		expect(screen.queryByText("Failed")).not.toBeInTheDocument();
	});

	test("the same resetKey leaves the fallback as it is", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const view = (explode: boolean) => (
			<ErrorBoundary
				resetKey="same"
				fallback={() => <p>Failed</p>}
			>
				<Bomb explode={explode} />
			</ErrorBoundary>
		);
		const { rerender } = render(view(true));
		rerender(view(false));
		expect(screen.getByText("Failed")).toBeInTheDocument();
	});

	test("a new resetKey that still throws shows the fallback again", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		const view = (resetKey: number) => (
			<ErrorBoundary
				resetKey={resetKey}
				fallback={() => <p>Failed</p>}
			>
				<Bomb explode />
			</ErrorBoundary>
		);
		const { rerender } = render(view(1));
		rerender(view(2));
		expect(screen.getByText("Failed")).toBeInTheDocument();
	});

	test("a new resetKey does nothing while the children draw", () => {
		const { rerender } = render(
			<ErrorBoundary
				resetKey={1}
				fallback={() => <p>Failed</p>}
			>
				<p>Fine</p>
			</ErrorBoundary>,
		);
		rerender(
			<ErrorBoundary
				resetKey={2}
				fallback={() => <p>Failed</p>}
			>
				<p>Fine</p>
			</ErrorBoundary>,
		);
		expect(screen.getByText("Fine")).toBeInTheDocument();
	});
});
