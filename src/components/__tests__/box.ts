/**
 * Gives an element a box from 500 to 600 px across and 100 to 132 px down. jsdom lays nothing
 * out, so a popover, which it sizes at zero, can then be placed from its trigger: under it, its
 * top is 132 px plus the gap, and its left is the edge or the middle it lines up with.
 */
export function giveBox(element: Element): void {
	element.getBoundingClientRect = () =>
		({
			x: 500,
			y: 100,
			left: 500,
			top: 100,
			right: 600,
			bottom: 132,
			width: 100,
			height: 32,
		}) as DOMRect;
}
