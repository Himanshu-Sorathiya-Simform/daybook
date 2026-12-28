import { hotkey } from "@tanstack/react-hotkeys";

/** The keys that delete the selection: a Mac's Delete key types Backspace. */
export const DELETE_KEYS = hotkey({ default: "Delete", alternates: ["Backspace"] });
