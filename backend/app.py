import asyncio
import ipaddress
import os
import socket
import tempfile
from pathlib import Path
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, HttpUrl, field_validator
from starlette.background import BackgroundTask

app = FastAPI(title="Tyson Downloader API", version="0.1.0")
origins = [x.strip() for x in os.getenv("ALLOWED_ORIGINS", "http://127.0.0.1:5500,http://localhost:5500").split(",") if x.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

MAX_BYTES = 500 * 1024 * 1024
TIMEOUT_SECONDS = 900
ALLOWED_TYPES = {"video/mp4", "video/quicktime", "video/webm", "video/x-m4v", "application/octet-stream"}

class ConvertRequest(BaseModel):
    url: HttpUrl
    format: str = "mp4"
    quality: str = "source"

    @field_validator("format")
    @classmethod
    def valid_format(cls, value):
        if value not in {"mp4", "mp3"}:
            raise ValueError("Choose MP4 or MP3.")
        return value

    @field_validator("quality")
    @classmethod
    def valid_quality(cls, value):
        if value not in {"source", "720", "1080"}:
            raise ValueError("Choose original, 720p, or 1080p.")
        return value

def validate_public_url(url: str):
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise HTTPException(400, "Use a public HTTPS direct media URL.")
    try:
        addresses = socket.getaddrinfo(parsed.hostname, 443, type=socket.SOCK_STREAM)
    except socket.gaierror:
        raise HTTPException(400, "The media host could not be resolved.")
    for item in addresses:
        ip = ipaddress.ip_address(item[4][0])
        if not ip.is_global:
            raise HTTPException(400, "Private or local network URLs are not allowed.")

async def fetch_media(url: str, destination: Path):
    current = url
    async with httpx.AsyncClient(timeout=httpx.Timeout(45, read=90), follow_redirects=False) as client:
        for _ in range(4):
            validate_public_url(current)
            async with client.stream("GET", current, headers={"User-Agent": "TysonDownloader/0.1"}) as response:
                if response.status_code in {301, 302, 303, 307, 308}:
                    location = response.headers.get("location")
                    if not location:
                        raise HTTPException(400, "The media URL returned an invalid redirect.")
                    current = urljoin(current, location)
                    continue
                if response.status_code != 200:
                    raise HTTPException(400, f"Media host returned HTTP {response.status_code}.")
                content_type = response.headers.get("content-type", "").split(";")[0].lower()
                if content_type not in ALLOWED_TYPES:
                    raise HTTPException(415, "The URL does not appear to point directly to a supported video file.")
                length = response.headers.get("content-length")
                if length and int(length) > MAX_BYTES:
                    raise HTTPException(413, "The source file is larger than the 500 MB starter limit.")
                total = 0
                with destination.open("wb") as output:
                    async for chunk in response.aiter_bytes():
                        total += len(chunk)
                        if total > MAX_BYTES:
                            raise HTTPException(413, "The source file is larger than the 500 MB starter limit.")
                        output.write(chunk)
                if total == 0:
                    raise HTTPException(400, "The media file is empty.")
                return
        raise HTTPException(400, "Too many redirects.")

@app.get("/api/health")
async def health():
    return {"ok": True, "service": "Tyson Downloader API"}

@app.post("/api/convert")
async def convert(payload: ConvertRequest):
    ffmpeg = os.getenv("FFMPEG_PATH", "ffmpeg")
    work = Path(tempfile.mkdtemp(prefix="tyson-"))
    source = work / "source.media"
    output = work / ("converted.mp3" if payload.format == "mp3" else "converted.mp4")
    try:
        await fetch_media(str(payload.url), source)
        command = [ffmpeg, "-nostdin", "-y", "-i", str(source), "-map", "0:a:0"]
        if payload.format == "mp3":
            command += ["-vn", "-codec:a", "libmp3lame", "-q:a", "2", str(output)]
        else:
            command = [ffmpeg, "-nostdin", "-y", "-i", str(source), "-map", "0:v:0", "-map", "0:a?", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-c:a", "aac", "-movflags", "+faststart"]
            if payload.quality in {"720", "1080"}:
                command += ["-vf", f"scale=-2:min(ih,{payload.quality})"]
            command += [str(output)]
        try:
            process = await asyncio.create_subprocess_exec(*command, stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE)
            _, stderr = await asyncio.wait_for(process.communicate(), timeout=TIMEOUT_SECONDS)
        except FileNotFoundError:
            raise HTTPException(503, "FFmpeg is not installed on the backend.")
        except asyncio.TimeoutError:
            process.kill()
            await process.wait()
            raise HTTPException(408, "Conversion exceeded the 15-minute processing limit.")
        if process.returncode != 0 or not output.exists():
            detail = stderr.decode(errors="ignore")[-1200:]
            raise HTTPException(422, "Could not convert this media file. " + detail)
        return FileResponse(output, media_type="audio/mpeg" if payload.format == "mp3" else "video/mp4",
                            filename=f"tyson-download.{payload.format}",
                            background=BackgroundTask(lambda: __import__("shutil").rmtree(work, ignore_errors=True)))
    except Exception:
        __import__("shutil").rmtree(work, ignore_errors=True)
        raise
