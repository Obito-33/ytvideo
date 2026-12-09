// Set this to your deployed API origin when the backend is live.
const API_BASE = "";

const form = document.querySelector("#form");
const urlInput = document.querySelector("#url");
const formatInput = document.querySelector("#format");
const qualityInput = document.querySelector("#quality");
const qualityWrap = document.querySelector("#quality-wrap");
const statusBox = document.querySelector("#status");
const prepareButton = document.querySelector("#prepare");
const downloadButton = document.querySelector("#download");
const youtubePreview = document.querySelector("#youtube-preview");
const youtubeFrame = document.querySelector("#youtube-frame");
const youtubeOpenLink = document.querySelector("#youtube-open-link");

formatInput.addEventListener("change", () => {
  qualityWrap.hidden = formatInput.value === "mp3";
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const raw = urlInput.value.trim();
  const youtubeId = getYouTubeVideoId(raw);
  if (youtubeId) {
    showYouTubePreview(youtubeId);
    showStatus("YouTube link detected. Preview is available below; YouTube downloads are not supported.");
    return;
  }
  hideYouTubePreview();
  const url = validateDirectUrl();
  if (!url) return;
  showStatus("Direct media link format looks valid. Choose your output and select Download file.");
});

downloadButton.addEventListener("click", async () => {
  const raw = urlInput.value.trim();
  const youtubeId = getYouTubeVideoId(raw);
  if (youtubeId) {
    showYouTubePreview(youtubeId);
    showStatus("YouTube videos can be previewed here, but cannot be downloaded or converted by this tool.", true);
    return;
  }
  const url = validateDirectUrl();
  if (!url) return;

  if (!API_BASE) {
    showStatus("The downloader backend is not connected yet. Direct-file conversion will work after backend setup.", true);
    return;
  }

  setBusy(true);
  showStatus("Processing your media… keep this tab open.");
  try {
    const response = await fetch(`${API_BASE.replace(/\\/$/, "")}/api/convert`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        format: formatInput.value,
        quality: formatInput.value === "mp3" ? "source" : qualityInput.value
      })
    });
    if (!response.ok) {
      let message = "Processing failed. Check the URL and try again.";
      try {
        const data = await response.json();
        if (data.detail) message = data.detail;
      } catch {}
      throw new Error(message);
    }
    const blob = await response.blob();
    const disposition = response.headers.get("Content-Disposition") || "";
    const match = disposition.match(/filename\\*?=(?:UTF-8''|")?([^";]+)/i);
    const filename = match ? decodeURIComponent(match[1].replace(/"$/, "")) : `tyson-download.${formatInput.value}`;
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
    showStatus("Your file is ready.");
  } catch (error) {
    showStatus(error.message || "Something went wrong. Please try again.", true);
  } finally {
    setBusy(false);
  }
});

function getYouTubeVideoId(raw) {
  try {
    const parsed = new URL(raw);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtu.be") return parsed.pathname.split("/").filter(Boolean)[0] || null;
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      if (parsed.pathname === "/watch") return parsed.searchParams.get("v");
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (["shorts", "embed", "live"].includes(parts[0])) return parts[1] || null;
    }
  } catch {}
  return null;
}

function showYouTubePreview(videoId) {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    showStatus("That YouTube link does not contain a valid video ID.", true);
    hideYouTubePreview();
    return;
  }
  youtubeFrame.src = `https://www.youtube.com/embed/${videoId}`;
  youtubeOpenLink.href = `https://www.youtube.com/watch?v=${videoId}`;
  youtubePreview.hidden = false;
}

function hideYouTubePreview() {
  youtubeFrame.src = "about:blank";
  youtubePreview.hidden = true;
}

function validateDirectUrl() {
  const raw = urlInput.value.trim();
  if (!raw) {
    showStatus("Paste a direct media-file URL first.", true);
    urlInput.focus();
    return null;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Only HTTP and HTTPS links are supported.");
    }
    if (!parsed.hostname || !parsed.hostname.includes(".")) {
      throw new Error("Enter a valid direct media-file URL.");
    }
    return parsed.href;
  } catch (error) {
    showStatus(error.message || "Enter a valid URL beginning with https:// or http://.", true);
    urlInput.focus();
    return null;
  }
}

function setBusy(busy) {
  downloadButton.disabled = busy;
  prepareButton.disabled = busy;
  downloadButton.innerHTML = busy ? "Processing…" : 'Download file <span>↗</span>';
}

function showStatus(message, error = false) {
  statusBox.textContent = message;
  statusBox.className = error ? "status error" : "status";
}
