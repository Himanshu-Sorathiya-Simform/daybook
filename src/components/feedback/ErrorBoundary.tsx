"use client";

import { Component, type ReactNode } from "react";

export type ErrorBoundaryProps = {
	/** What shows in place of the children after one throws while rendering. `retry` draws the
	 * children again. */
	fallback: (retry: () => void) => ReactNode;
	children: ReactNode;
	/** When this changes while the fallback shows, the children are drawn again, for example
	 * because the data they draw has been replaced. */
	resetKey?: unknown;
};

type State = { failed: boolean };

/**
 * Keeps one part of a page from taking the rest down: when something below it throws while
 * rendering, it shows `fallback` instead, and the rest of the page keeps working. The fallback's
 * `retry` draws the children again, which fails again if the cause is still there; so does a new `resetKey`. A class, since
 * React has no hook for this.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, State> {
	override state: State = { failed: false };

	static getDerivedStateFromError(): State {
		return { failed: true };
	}

	override componentDidUpdate(previous: ErrorBoundaryProps) {
		if (this.state.failed && previous.resetKey !== this.props.resetKey) {
			this.setState({ failed: false });
		}
	}

	private readonly retry = () => this.setState({ failed: false });

	override render() {
		return this.state.failed ?
				this.props.fallback(this.retry)
			:	this.props.children;
	}
}
