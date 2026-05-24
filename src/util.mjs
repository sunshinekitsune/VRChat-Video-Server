import { ansi } from "./config.mjs";

export function timeToSeconds(str) {
	const parts = str.split(":");
	if (parts.length === 3) {
		return (
			parseFloat(parts[0]) * 3600 +
			parseFloat(parts[1]) * 60 +
			parseFloat(parts[2])
		);
	}
	return 0;
}

export function makeBar(percent, width = 30) {
	const filled = Math.round(width * Math.max(0, Math.min(1, percent)));
	const empty = width - filled;
	return (
		`${ansi.success}█${ansi.reset}`.repeat(filled) +
		`${ansi.muted}░${ansi.reset}`.repeat(empty)
	);
}

// biome-ignore lint/suspicious/noControlCharactersInRegex: intentionally matching ansi escape codes
const ansiRegex = /\x1B\[[0-9;]*[a-zA-Z]/g;
export function wrapLine(content, width = 108) {
	const length = content.replace(ansiRegex, "").length;
	const padding = Math.max(0, width - length);
	return `${ansi.border}│${ansi.reset}${content}${" ".repeat(padding)}${ansi.border}│${ansi.reset}\n`;
}
