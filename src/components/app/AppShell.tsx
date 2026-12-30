"use client";

import { HotkeysProvider, useHotkey } from "@tanstack/react-hotkeys";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import {
	I18nProvider as AriaI18nProvider,
	RouterProvider as AriaRouterProvider,
} from "react-aria-components";

import { Toaster } from "@/components/feedback/Toaster";
import { type AddSlot, AddSlotContext } from "@/hooks/useAddSlot";
import { useBootCatchUp } from "@/hooks/useBootCatchUp";
import { useLogout } from "@/hooks/useLogout";
import { useMe } from "@/hooks/useMe";
import { SHORTCUTS_COOKIE, writeDeviceCookie } from "@/lib/device-cookies";
import { writeSidebarChoice } from "@/lib/sidebar";
import { BottomBar } from "./BottomBar";
import { Header } from "./Header";
import { LapseBanner } from "./LapseBanner";
import { NavShortcuts } from "./NavShortcuts";
import { SessionCheck } from "./SessionCheck";
import { SessionExpiredBanner } from "./SessionExpiredBanner";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { Sidebar } from "./Sidebar";
import { UserMenu } from "./UserMenu";

export type AppShellProps = {
	/** The signed-in user as the server read them; `/api/me` takes over once it answers, so a
	 * new name shows without a reload. */
	user: { name: string; email: string };
	/** The profile's `dateLocale` (BR-F02-19). React Aria's dates, times and calendars follow
	 * it, not the browser's language: month names, the order of a date's parts and the hour
	 * cycle. */
	dateLocale: string;
	/** The sidebar's width from its cookie (D-513). */
	rail: boolean;
	/** The login screen an offline logout leaves in this tab (D-502, D-515). */
	loggedOut: ReactNode;
	/** Whether this device has single-key shortcuts on, from its cookie (D-672). */
	shortcutsOn?: boolean;
	children: ReactNode;
};

/** `?` opens the shortcut list; the account menu does too, for when single keys are off. */
function HelpShortcut({ onOpen }: Readonly<{ onOpen: () => void }>) {
	useHotkey({ key: "?" }, onOpen, {
		meta: { name: "Show this list", group: "Anywhere" },
	});
	return null;
}

/**
 * The frame of every logged-in page (root section 4): the session check and its banner, the
 * lapse banner, the sidebar from 768px up, the header, the page, the bottom bar below 768px, and the toasts.
 * React Aria links navigate through Next's router, so the shell stays mounted between pages,
 * and React Aria formats dates in the profile's locale. It also makes the boot catch-up call, which
 * creates the Subscription charges that are due (root 5.2). The header's and the bottom bar's Add
 * call what the page's entry dialog put in the Add slot (D-548).
 */
export function AppShell({
	user,
	dateLocale,
	rail: railAtLoad,
	loggedOut,
	shortcutsOn: onAtLoad = true,
	children,
}: Readonly<AppShellProps>) {
	const [shortcutsOn, setShortcutsOn] = useState(onAtLoad);
	const [helpOpen, setHelpOpen] = useState(false);
	const pathname = usePathname();
	const router = useRouter();
	const [rail, setRail] = useState(railAtLoad);
	const { data: me } = useMe();
	useBootCatchUp();
	const { state: logout, logout: startLogout } = useLogout();
	const shown = me?.user ?? user;
	const addRef = useRef<(() => void) | null>(null);
	const [slot] = useState<AddSlot>(() => ({
		register: (open) => {
			addRef.current = open;
			return () => {
				if (addRef.current === open) addRef.current = null;
			};
		},
	}));
	const add = () => addRef.current?.();

	if (logout === "offline") return loggedOut;

	return (
		<AriaI18nProvider locale={dateLocale}>
			<AriaRouterProvider navigate={(path) => router.push(path)}>
				<HotkeysProvider
					suspendCharacterKeys={!shortcutsOn}
					onSuspendCharacterKeysChange={(off) => {
						setShortcutsOn(!off);
						writeDeviceCookie(SHORTCUTS_COOKIE, off ? "off" : "on");
					}}
				>
					<AddSlotContext value={slot}>
						<SessionCheck />
						<NavShortcuts />
						<HelpShortcut onOpen={() => setHelpOpen(true)} />
						<ShortcutsDialog
							isOpen={helpOpen}
							onOpenChange={setHelpOpen}
						/>
						<a
							href="#content"
							className="bg-page text-label text-ink rounded-control sr-only z-50 px-3 py-2 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
						>
							Skip to content
						</a>
						{/* Signing out ends the session first, and that is no expiry to warn about. */}
						{logout === "idle" && <SessionExpiredBanner />}
						<LapseBanner />
						<div className="bg-page flex min-h-dvh">
							<Sidebar
								pathname={pathname}
								rail={rail}
								onRailChange={(next) => {
									setRail(next);
									writeSidebarChoice(next);
								}}
								className="max-md:hidden"
							/>
							<div className="flex min-w-0 flex-1 flex-col">
								<Header onAdd={add}>
									<UserMenu
										name={shown.name}
										email={shown.email}
										loggingOut={logout === "running"}
										onLogout={() => void startLogout()}
										onShortcuts={() => setHelpOpen(true)}
									/>
								</Header>
								<main
									id="content"
									tabIndex={-1}
									className="flex-1 outline-none max-md:pb-(--bottom-bar-height)"
								>
									{children}
								</main>
							</div>
						</div>
						<BottomBar
							pathname={pathname}
							onAdd={add}
							className="md:hidden"
						/>
						<Toaster />
					</AddSlotContext>
				</HotkeysProvider>
			</AriaRouterProvider>
		</AriaI18nProvider>
	);
}
