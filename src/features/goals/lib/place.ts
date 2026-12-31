/** The server's messages under the boxes they are about, and the first of the rest as the
 * dialog's own line. `boxes` names the box of each path the dialog shows. */
export function placeUnder<Box extends string>(
	fields: Record<string, string>,
	boxes: Readonly<Record<string, Box>>,
): { fields: Partial<Record<Box, string>>; line: string | null } {
	const placed: Partial<Record<Box, string>> = {};
	let line: string | null = null;
	for (const [path, message] of Object.entries(fields)) {
		const box = boxes[path];
		if (box) placed[box] = message;
		else line ??= message;
	}
	return { fields: placed, line };
}
