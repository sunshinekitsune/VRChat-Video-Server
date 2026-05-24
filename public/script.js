function copyText(text) {
	const textarea = document.createElement("textarea");
	textarea.value = text;
	document.body.appendChild(textarea);
	textarea.select();
	document.execCommand("copy");
	document.body.removeChild(textarea);
}

fetch("/api/videos")
	.then((res) => {
		if (!res.ok) {
			console.error(res);
			throw new Error("Network response error");
		}
		return res.json();
	})
	.then((videos) => {
		const list = document.getElementById("video-list");
		if (!list) {
			return;
		}
		list.textContent = "";

		if (videos.length === 0) {
			const emptyMessage = document.createElement("li");
			emptyMessage.className = "status-message";
			emptyMessage.textContent = "No system content available.";
			list.appendChild(emptyMessage);
			return;
		}

		videos.forEach((vid) => {
			const li = document.createElement("li");
			li.className = "video-item";

			const nameSpan = document.createElement("span");
			nameSpan.className = "video-name";
			nameSpan.textContent = vid;
			li.appendChild(nameSpan);

			const btn = document.createElement("button");
			btn.className = "vrchat-btn";
			btn.textContent = "Copy Link";
			btn.addEventListener("click", () => {
				const videoUrl = `${window.location.origin}/output/${encodeURIComponent(vid)}`;
				copyText(videoUrl);

				btn.textContent = "Copied!";
				setTimeout(() => {
					btn.textContent = "Copy Link";
				}, 1500);
			});

			li.appendChild(btn);
			list.appendChild(li);
		});
	})
	.catch(() => {
		const list = document.getElementById("video-list");
		if (!list) {
			return;
		}

		list.textContent = "";

		const errorMessage = document.createElement("li");
		errorMessage.className = "status-message";
		errorMessage.style.color = "#ff5f5f"; // should be a class but zzz
		errorMessage.textContent = "Error loading data panel.";

		list.appendChild(errorMessage);
	});
