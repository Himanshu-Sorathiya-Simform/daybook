"use client";

import {
	useHotkeyRegistrations,
	useSuspendCharacterKeys,
} from "@tanstack/react-hotkeys";
import { Switch as AriaSwitch } from "react-aria-components";

import { Dialog } from "@/components/surfaces/Dialog";
import { cn } from "@/lib/cn";
import { shortcutLabel } from "@/lib/shortcut-label";

export type ShortcutsDialogProps = {
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
};

/**
 * The keyboard shortcuts of the page being shown, read from what is registered, so the list
 * cannot drift from the keys (D-676), and the switch that turns single-key shortcuts off for
 * this device (D-672, WCAG 2.1.4).
 */
export function ShortcutsDialog({
	isOpen,
	onOpenChange,
}: Readonly<ShortcutsDialogProps>) {
	const [off, setOff] = useSuspendCharacterKeys();
	const registrations = useHotkeyRegistrations();
	const groups = new Map<string, Map<string, string>>();
	for (const { hotkey, options } of registrations) {
		const { name, group } = options.meta ?? {};
		if (!name || !group) continue;
		const rows = groups.get(group) ?? new Map<string, string>();
		const keys =
			Array.isArray(hotkey) ?
				hotkey.map((step) => shortcutLabel(step)).join(" then ")
			:	shortcutLabel(hotkey);
		rows.set(name, keys);
		groups.set(group, rows);
	}

	return (
		<Dialog
			title="Keyboard shortcuts"
			isOpen={isOpen}
			onOpenChange={onOpenChange}
			isDismissable
		>
			<AriaSwitch
				isSelected={!off}
				onChange={(on) => setOff(!on)}
				className="text-body text-ink group flex cursor-pointer items-center gap-2.5 max-md:min-h-11"
			>
				{({ isSelected, isFocusVisible }) => (
					<>
						<span
							aria-hidden="true"
							className={cn(
								"border-edge flex h-5.5 w-10 shrink-0 items-center rounded-full border px-0.5",
								isSelected ? "bg-ink justify-end" : "bg-soft",
								isFocusVisible && "focus-ring",
							)}
						>
							<span
								className={cn(
									"size-4 rounded-full",
									isSelected ? "bg-page" : "bg-ink-3",
								)}
							/>
						</span>
						<span>Single-key shortcuts</span>
					</>
				)}
			</AriaSwitch>
			<p className="text-caption text-ink-2">
				Letters, / and ? on their own. Turn them off if voice typing or an
				accidental press triggers them. Saved on this device.
			</p>
			{[...groups].map(([group, rows]) => (
				<section
					key={group}
					aria-label={group}
				>
					<h3 className="text-body text-ink font-semibold">{group}</h3>
					<dl className="mt-1 flex flex-col gap-1">
						{[...rows].map(([name, keys]) => (
							<div
								key={name}
								className="text-body text-ink-2 flex justify-between gap-3"
							>
								<dt>{name}</dt>
								<dd>
									<kbd className="rounded-kbd border-line-strong text-small border px-1.5 font-sans">
										{keys}
									</kbd>
								</dd>
							</div>
						))}
					</dl>
				</section>
			))}
		</Dialog>
	);
}
