# Tyson Downloader

A starter direct-media URL converter. It accepts direct HTTPS links to supported media files that the user owns or is authorized to process. It is not a YouTube-page downloader and does not bypass DRM, login walls, paywalls, or platform restrictions.

## Architecture
- `frontend/`: static HTML/CSS/JS, suitable for GitHub Pages after configuring the Pages publishing folder.
- `backend/`: FastAPI + FFmpeg conversion API.
- `render.yaml`: starter Render Blueprint for the backend.

## Features
- Direct HTTPS media URL input
- MP4 output: original dimensions, capped to 720p, or capped to 1080p
- MP3 audio extraction
- 500 MB source cap and 15-minute conversion cap
- Temporary server files are removed after each request

## Local development
Install FFmpeg, then from `backend/` run:
```bash
python -m venv .venv
pip install -r requirements.txt
uvicorn app:app --reload --port 8000
```
From repository root run:
```bash
python -m http.server 5500 --directory frontend
```
Open http://127.0.0.1:5500.

Before deploying, change `API_BASE` in `frontend/app.js` to the backend URL. Set `ALLOWED_ORIGINS` to the exact frontend origin.

## Important
This is an MVP scaffold, not a hardened public download proxy. Before public launch, add authentication, per-user quotas, rate limiting, request concurrency limits, robust DNS/IP pinning against SSRF and abuse monitoring. Free hosting has CPU, memory, bandwidth, ephemeral disk and execution limits; large or long videos are not guaranteed to work on a free instance. Only process media you own or have permission to use.
