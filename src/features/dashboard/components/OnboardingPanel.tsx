"use client";

import { EmptyState } from "@/components/feedback/EmptyState";
import { Section } from "@/components/surfaces/Section";
import { useEntryDialog } from "@/features/transactions/hooks/useEntryDialog";
import { PAGE_TEXT } from "../lib/messages";

/**
 * The one panel an empty account sees in place of the month summary and the finance widgets
 * (BR-F08-19): "Welcome to Daybook" and a single action, Add Transaction, which opens the
 * app's entry dialog. Load demo data joins it when F15 is built (D-640). The first row of any
 * kind removes the panel, since the dashboard refetches after every finance write (D-295).
 */
export function OnboardingPanel() {
	const { openNew } = useEntryDialog();
	return (
		<Section>
			<EmptyState
				title={PAGE_TEXT.welcomeTitle}
				body={PAGE_TEXT.welcomeBody}
				action={PAGE_TEXT.addTransaction}
				onAction={() => openNew()}
			/>
		</Section>
	);
}
