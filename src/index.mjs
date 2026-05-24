import { execSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import {
	CONCURRENT_WORKERS,
	INPUT_DIRECTORY,
	OUTPUT_DIRECTORY,
	PUBLIC_DIRECTORY,
	SERVER_PORT,
	TEMP_DIRECTORY,
} from "./config.mjs";
import { log } from "./log.mjs";
import { animationFrame } from "./render.mjs";
import { state } from "./state.mjs";
import { timeToSeconds } from "./util.mjs";

if (fs.existsSync(TEMP_DIRECTORY)) {
	fs.rmSync(TEMP_DIRECTORY, {
		force: true,
		recursive: true,
	});
}

if (process.platform === "win32") {
	try {
		execSync("mode con: cols=112 lines=35");
	} catch (_e) {}
}

for (const directory of [
	INPUT_DIRECTORY,
	PUBLIC_DIRECTORY,
	OUTPUT_DIRECTORY,
	TEMP_DIRECTORY,
]) {
	if (!fs.existsSync(directory)) {
		fs.mkdirSync(directory, { recursive: true });
	}
}

for (let i = 0; i < CONCURRENT_WORKERS; i++) {
	state.workers.push({
		actionType: "",
		active: false,
		currentSec: 0,
		durationSec: 0,
		file: "",
		isError: false,
		percent: 0,
		timeStr: "00:00:00",
	});
}

animationFrame();

const app = express();
app.use((req, res, next) => {
	res.header("Access-Control-Allow-Origin", "*");
	res.header("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
	res.header(
		"Access-Control-Allow-Headers",
		"Origin, X-Requested-With, Content-Type, Accept",
	);
	if (req.method === "OPTIONS") {
		return res.sendStatus(200);
	}
	next();
});
app.use(express.static(PUBLIC_DIRECTORY));
app.get("/api/videos", (_req, response) => {
	fs.readdir(OUTPUT_DIRECTORY, (error, files) => {
		if (error) {
			return response.status(500).json([]);
		}

		const videos = files.filter((file) => file.endsWith(".mp4"));
		response.json(videos);
	});
});
app.listen(SERVER_PORT, "0.0.0.0", () => {
	log(
		`Listening externally on port ${SERVER_PORT} (http://localhost:${SERVER_PORT})`,
		"success",
	);
	processVideo();
});

async function processVideo() {
	log("Checking input directory for media files...");
	let files;
	try {
		files = fs.readdirSync(INPUT_DIRECTORY);
	} catch (error) {
		log(`Error reading input directory: ${error.message}`, "error");
		return;
	}
	try {
		const outputFiles = fs.readdirSync(OUTPUT_DIRECTORY);
		const inputBaseNames = new Set(
			files
				.filter((f) => !f.startsWith("."))
				.map((f) => path.basename(f, path.extname(f))),
		);
		let deletedCount = 0;
		for (const outFile of outputFiles) {
			if (outFile.startsWith(".") || !outFile.endsWith(".mp4")) {
				continue;
			}

			const outExt = path.extname(outFile);
			const outBaseName = path.basename(outFile, outExt);
			if (!inputBaseNames.has(outBaseName)) {
				const outPath = path.join(OUTPUT_DIRECTORY, outFile);
				if (fs.existsSync(outPath) && fs.statSync(outPath).isFile()) {
					fs.unlinkSync(outPath);
					deletedCount++;
				}
			}
		}

		if (deletedCount > 0) {
			log(
				`Cleanup complete. Removed ${deletedCount} orphaned output file(s).`,
				"info",
			);
		} else {
			log("No orphans to remove!", "info");
		}
	} catch (_err) {}

	const tasks = [];
	for (const file of files) {
		if (file.startsWith(".")) {
			continue;
		}

		const ext = path.extname(file);
		const baseName = path.basename(file, ext);
		const outFile = `${baseName}.mp4`;
		const inPath = path.join(INPUT_DIRECTORY, file);
		const outPath = path.join(OUTPUT_DIRECTORY, outFile);
		const tempPath = path.join(TEMP_DIRECTORY, outFile);
		if (!fs.existsSync(outPath)) {
			tasks.push({ file, inPath, outPath, tempPath });
		}
	}
	if (tasks.length === 0) {
		state.isFinished = true;
		state.needsRedraw = true;
		return;
	}
	state.totalFiles = tasks.length;
	state.completedFiles = 0;
	state.needsRedraw = true;
	log(
		`Found ${tasks.length} new video(s) to process. Starting ${CONCURRENT_WORKERS} workers.`,
		"info",
	);

	let taskIndex = 0;
	const workerThreads = Array.from(
		{ length: CONCURRENT_WORKERS },
		async (_, workerId) => {
			while (taskIndex < tasks.length) {
				const task = tasks[taskIndex++];
				state.workers[workerId] = {
					actionType: "Getting Metadata...",
					active: true,
					currentSec: 0,
					durationSec: 0,
					file: task.file,
					isError: false,
					percent: 0,
					timeStr: "00:00:00",
				};
				state.needsRedraw = true;
				try {
					await convertVideo(task, workerId);
				} catch (_err) {}
				state.completedFiles++;
				state.workers[workerId].active = false;
				state.needsRedraw = true;
			}
		},
	);

	await Promise.all(workerThreads);
	state.isFinished = true;
	state.needsRedraw = true;
}

function analyzeMedia(filePath) {
	return new Promise((resolve) => {
		const ffprobe = spawn("ffprobe", [
			"-v",
			"error",
			"-print_format",
			"json",
			"-show_streams",
			"-show_format",
			filePath,
		]);
		let stdoutData = "";
		ffprobe.stdout.on("data", (data) => (stdoutData += data.toString()));
		ffprobe.on("close", (code) => {
			if (code !== 0) {
				return resolve(null);
			}
			try {
				const info = JSON.parse(stdoutData);
				const videoStream = info.streams.find(
					(s) => s.codec_type === "video",
				);
				const audioStream = info.streams.find(
					(s) => s.codec_type === "audio",
				);
				const duration = info.format?.duration
					? parseFloat(info.format.duration)
					: 0;
				resolve({
					audioCodec: audioStream ? audioStream.codec_name : null,
					duration: duration,
					hasAudio: !!audioStream,
					hasVideo: !!videoStream,
					height: videoStream
						? parseInt(videoStream.height, 10)
						: null,
					videoCodec: videoStream ? videoStream.codec_name : null,
					width: videoStream ? parseInt(videoStream.width, 10) : null,
				});
			} catch (_err) {
				resolve(null);
			}
		});
	});
}

const timeMatchRegex = /time=(\d{2}:\d{2}:\d{2}\.\d{2})/;
async function convertVideo(task, workerId) {
	try {
		const analysis = await analyzeMedia(task.inPath);
		if (!analysis) {
			log(`Metadata analysis failed on "${task.file}"`, "error");
			throw new Error("Analysis failed");
		}
		const {
			videoCodec,
			width,
			height,
			audioCodec,
			hasAudio,
			hasVideo,
			duration,
		} = analysis;
		const supportedVideoCodecs = ["h264"];
		const supportedAudioCodecs = ["aac", "mp3"];
		const isVideoCodecSupported = hasVideo
			? supportedVideoCodecs.includes(videoCodec)
			: true;
		const isAudioCodecSupported = hasAudio
			? supportedAudioCodecs.includes(audioCodec)
			: true;
		const isResEven = hasVideo ? width % 2 === 0 && height % 2 === 0 : true;
		const needsVideoTranscode =
			hasVideo && (!isVideoCodecSupported || !isResEven);
		const needsAudioTranscode = hasAudio && !isAudioCodecSupported;
		state.workers[workerId].durationSec = duration;
		state.needsRedraw = true;
		const ffmpegArgs = ["-y", "-i", task.inPath];
		const profileLogs = [];
		if (hasVideo) {
			ffmpegArgs.push("-map", "0:v:0");
			if (needsVideoTranscode) {
				ffmpegArgs.push(
					"-c:v",
					"h264_nvenc",
					"-preset",
					"fast",
					"-rc",
					"vbr",
					"-cq",
					"22",
					"-b:v",
					"0",
					"-pix_fmt",
					"yuv420p",
				);
				if (!isResEven) {
					ffmpegArgs.push("-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2");
				}
				profileLogs.push(`H.264 NVENC`);
			} else {
				ffmpegArgs.push("-c:v", "copy");
				profileLogs.push(`Lossless Video`);
			}
		}
		if (hasAudio) {
			ffmpegArgs.push("-map", "0:a:0");
			ffmpegArgs.push("-c:a", "aac", "-b:a", "192k");
			profileLogs.push(`AAC Audio (Resynced)`);
		} else {
			ffmpegArgs.push("-an");
		}
		ffmpegArgs.push("-movflags", "+faststart");
		ffmpegArgs.push(task.tempPath);
		const isTranscoding = needsVideoTranscode || needsAudioTranscode;
		state.workers[workerId].actionType = isTranscoding
			? `Transcoding [${profileLogs.join(" + ")}]`
			: "Instant Copy [Lossless Audio+Video]";
		if (isTranscoding) {
			log(`Transcoding "${task.file}" via NVENC.`, "warn");
		}
		return new Promise((resolve, reject) => {
			try {
				const ffmpeg = spawn("ffmpeg", ffmpegArgs);
				let stderrOutput = "";
				ffmpeg.stderr.on("data", (data) => {
					const str = data.toString();
					stderrOutput += str;
					const timeMatch = str.match(timeMatchRegex);
					if (timeMatch) {
						const timeStr = timeMatch[1];
						const currentSec = timeToSeconds(timeStr);
						state.workers[workerId].timeStr = timeStr;
						state.workers[workerId].currentSec = currentSec;
						if (state.workers[workerId].durationSec > 0) {
							state.workers[workerId].percent =
								currentSec /
								state.workers[workerId].durationSec;
						} else if (!isTranscoding) {
							state.workers[workerId].percent = 1;
						}
						state.needsRedraw = true;
					}
				});
				ffmpeg.on("close", (code) => {
					if (code === 0) {
						try {
							fs.renameSync(task.tempPath, task.outPath);
						} catch (_err) {
							fs.copyFileSync(task.tempPath, task.outPath);
							fs.unlinkSync(task.tempPath);
						}
						log(`Finished processing "${task.file}"`, "success");
						state.workers[workerId].percent = 1.0;
						state.needsRedraw = true;
						resolve();
					} else {
						const lines = stderrOutput
							.split("\n")
							.map((l) => l.trim())
							.filter((l) => l.length > 0);
						const errorDetails =
							lines.slice(-3).join(" | ") || "Unknown Error";
						log(`Failed "${task.file}": ${errorDetails}`, "error");
						state.workers[workerId].isError = true;
						state.needsRedraw = true;
						if (fs.existsSync(task.tempPath)) {
							try {
								fs.unlinkSync(task.tempPath);
							} catch (_e) {}
						}
						reject(new Error("FFmpeg failed"));
					}
				});
			} catch (err) {
				log(`Worker Error on "${task.file}": ${err.message}`, "error");
				state.workers[workerId].isError = true;
				state.needsRedraw = true;
				reject(err);
			}
		});
	} catch (err) {
		log(`Worker Error on "${task.file}": ${err.message}`, "error");
		state.workers[workerId].isError = true;
		state.needsRedraw = true;
		throw err;
	}
}
