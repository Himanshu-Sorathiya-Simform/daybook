/** The colours a chart draws with, for each theme: the design tokens of `src/styles/colors.css`
 * (BR-F09-15). A canvas cannot read CSS variables, so they are copied here, and a test keeps the
 * two in step. */
export const CHART_TOKENS = {
	light: {
		page: "#ffffff",
		ink: "#1a1d23",
		ink2: "#4f5664",
		ink3: "#5f6673",
		line: "#e1e4e9",
		accent: "#2f4fa8",
		bar: "#5c6880",
		pos: "#1e7a4c",
		neg: "#b42318",
	},
	dark: {
		page: "#15171c",
		ink: "#eceef2",
		ink2: "#a9afbb",
		ink3: "#8d94a1",
		line: "#2e323b",
		accent: "#9cb4f7",
		bar: "#9aa6bf",
		pos: "#7fd3a8",
		neg: "#ff8a7a",
	},
} as const;

export type ChartThemeName = keyof typeof CHART_TOKENS;

/** The names the two themes are registered under (BR-F09-15). */
export const CHART_THEME_NAMES = {
	light: "daybook-light",
	dark: "daybook-dark",
} as const satisfies Record<ChartThemeName, string>;
