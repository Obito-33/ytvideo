// Set this to your deployed API origin when the backend is live.
// Example: https://your-downloader-api.onrender.com
const API_BASE = "";

const form = document.querySelector("#form");
const urlInput = document.querySelector("#url");
const formatInput = document.querySelector("#format");
const qualityInput = document.querySelector("#quality");
const qualityWrap = document.querySelector("#quality-wrap");
const statusBox = document.querySelector("#status");
const prepareButton = document.querySelector("#prepare");
const downloadButton = document.querySelector("#download");

formatInput.addEventListener("change", () => {
  qualityWrap.hidden = formatInput.value === "mp3";
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const url = validateDirectUrl();
  if (!url) return;
  showStatus("Link format looks valid. Choose your output and select Download file.");
});

downloadButton.addEventListener("click", async () => {
  const url = validateDirectUrl();
  if (!url) return;

  if (!API_BASE) {
    showStatus("The downloader backend is not connected yet. The website interface is ready; backend setup is the next step.", true);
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
    const match = disposition.match(/filename\*?=(?:UTF-8''|")?([^";]+)/i);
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
