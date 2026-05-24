import { ansi, CONCURRENT_WORKERS, GUI_FRAMERATE } from "./config.mjs";
import { state } from "./state.mjs";
import { makeBar, wrapLine } from "./util.mjs";

export function animationFrame() {
	setInterval(() => {
		if (!state.needsRedraw) {
			return;
		}
		state.needsRedraw = false;

		let frame = "";
		frame += `${ansi.hideCursor}${ansi.clearScreen}`;

		frame += `${ansi.border}╭────────────────────────────────────────────────────────────────────────────────────────────────────────────╮${ansi.reset}\n`;
		frame += wrapLine(
			`                                      ${ansi.bold}VRChat Video Server${ansi.reset}`,
		);
		frame += `${ansi.border}╰────────────────────────────────────────────────────────────────────────────────────────────────────────────╯${ansi.reset}\n\n`;

		const overallPercent =
			state.totalFiles === 0
				? 1
				: state.completedFiles / state.totalFiles;
		const overallPercentStr = Math.round(overallPercent * 100);
		frame += `  ${ansi.bold}[Overall Progress]${ansi.reset} [${makeBar(overallPercent, 50)}] ${ansi.bold}${overallPercentStr}%${ansi.reset} (${state.completedFiles}/${state.totalFiles})\n\n`;

		frame += `${ansi.border}╭─ ACTIVE THREADS (${CONCURRENT_WORKERS}) ───────────────────────────────────────────────────────────────────────────────────────╮${ansi.reset}\n`;
		state.workers.forEach((w, i) => {
			if (!w.active) {
				frame += wrapLine(
					`  ${ansi.bold}[Thread ${i + 1}]${ansi.reset} ${ansi.muted}Idle / Waiting for task...${ansi.reset}`,
				);
				frame += wrapLine(``);
			} else {
				const statusColor = w.isError ? ansi.error : ansi.warn;
				const displayFile =
					w.file.length > 85
						? `${w.file.substring(0, 82)}...`
						: w.file;
				frame += wrapLine(
					`  ${ansi.bold}[Worker ${i + 1}]${ansi.reset} ${statusColor}${w.actionType}${ansi.reset}`,
				);
				frame += wrapLine(
					`  File: ${ansi.bold}${displayFile}${ansi.reset}`,
				);
				if (w.durationSec > 0) {
					const percStr = Math.floor(w.percent * 100);
					frame += wrapLine(
						`  [${makeBar(w.percent, 40)}] ${ansi.bold}${percStr}%${ansi.reset} (${ansi.muted}${w.timeStr}${ansi.reset})`,
					);
				} else {
					frame += wrapLine(
						`  [${ansi.warn}▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓${ansi.reset}] ${ansi.bold}Processing...${ansi.reset} (${ansi.muted}${w.timeStr}${ansi.reset})`,
					);
				}
				frame += wrapLine(``);
			}
		});
		frame += `${ansi.border}╰────────────────────────────────────────────────────────────────────────────────────────────────────────────╯${ansi.reset}\n`;
		frame += `${ansi.border}╭─ LOGS ─────────────────────────────────────────────────────────────────────────────────────────────────────╮${ansi.reset}\n`;
		if (state.logs.length === 0) {
			frame += wrapLine(
				`  ${ansi.muted}No recent events...${ansi.reset}`,
			);
		} else {
			state.logs.forEach((ev) => {
				frame += wrapLine(`  ${ev}`);
			});
		}
		frame += `${ansi.border}╰────────────────────────────────────────────────────────────────────────────────────────────────────────────╯${ansi.reset}\n`;
		if (state.isFinished) {
			frame += `\n${ansi.success} All tasks completed successfully. VRChat video server is running and idle.${ansi.reset}\n`;
		}

		process.stdout.write(frame);
	}, 1000 / GUI_FRAMERATE);
	process.on("SIGINT", () => {
		process.stdout.write(
			`${ansi.showCursor}${ansi.reset}\n Shutting down server gracefully...\n`,
		);
		process.exit(0);
	});
}
