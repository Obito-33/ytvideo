// Set this to your deployed API URL before publishing the frontend.
const API_BASE = "http://127.0.0.1:8000";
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
  statusBox.className = "status";
  statusBox.textContent = urlInput.value.trim()
    ? "Ready. Choose MP4 or MP3, then select Download file."
    : "Enter a direct media URL first.";
});
downloadButton.addEventListener("click", async () => {
  const url = urlInput.value.trim();
  if (!url) { showStatus("Enter a direct media URL first.", true); return; }
  setBusy(true);
  showStatus("Processing your media… keep this tab open.");
  try {
    const response = await fetch(`${API_BASE}/api/convert`, {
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
      try { const data = await response.json(); message = data.detail || message; } catch {}
      throw new Error(message);
    }
    const blob = await response.blob();
    const disposition = response.headers.get("Content-Disposition") || "";
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const filename = match ? match[1] : `tyson-download.${formatInput.value}`;
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(objectUrl);
    showStatus("Your file is ready.");
  } catch (error) {
    showStatus(error.message || "Something went wrong.", true);
  } finally { setBusy(false); }
});
function setBusy(busy) {
  downloadButton.disabled = busy;
  prepareButton.disabled = busy;
  downloadButton.textContent = busy ? "Processing…" : "Download file ↗";
}
function showStatus(message, error = false) {
  statusBox.textContent = message;
  statusBox.className = error ? "status error" : "status";
}