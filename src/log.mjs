import { ansi } from "./config.mjs";
import { state } from "./state.mjs";

export const LogType = {
	error: "error",
	info: "info",
	success: "success",
	warn: "warn",
};

export function log(rawMessage, type = "info") {
	const timestamp = new Date().toLocaleTimeString();
	let color;
	switch (type) {
		case LogType.info:
			color = ansi.info;
			break;
		case LogType.warn:
			color = ansi.warn;
			break;
		case LogType.error:
			color = ansi.error;
			break;
		case LogType.success:
			color = ansi.success;
			break;
	}

	const message =
		rawMessage.length > 90
			? `${rawMessage.substring(0, 87)}...`
			: rawMessage;
	state.logs.push(`${color}[${timestamp}] ${message}${ansi.reset}`);
	if (state.logs.length > 10) {
		state.logs.shift();
	}

	state.needsRedraw = true;
}
