import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CONCURRENT_WORKERS = 3;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
export const SERVER_PORT = 3101;
export const ROOT_DIRECTORY = dirname(__dirname);
export const INPUT_DIRECTORY = join(ROOT_DIRECTORY, "input");
export const PUBLIC_DIRECTORY = join(ROOT_DIRECTORY, "public");
export const OUTPUT_DIRECTORY = join(PUBLIC_DIRECTORY, "output");
export const TEMP_DIRECTORY = join(ROOT_DIRECTORY, "temp");
export const GUI_FRAMERATE = 15;

export const ansi = {
	bold: "\x1b[1m",
	border: "",
	clearScreen: "\x1b[H\x1b[0J",
	error: "\x1b[31m", // red
	hideCursor: "\x1b[?25l",
	info: "\x1b[36m", // cyan
	muted: "\x1b[90m", // gray
	reset: "\x1b[0m",
	showCursor: "\x1b[?25h",
	success: "\x1b[32m", // green
	warn: "\x1b[33m", // yellow
};

ansi.border = ansi.info + ansi.bold;
