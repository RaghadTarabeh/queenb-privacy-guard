const MAX_VIDEO_DURATION_SECONDS = 15.5;
const MAX_SAMPLED_FRAMES = 15;

export function getFrameTimestamps(duration) {
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("The video has no readable duration.");
  }
  if (duration > MAX_VIDEO_DURATION_SECONDS) {
    throw new Error("Videos longer than 15 seconds are not supported.");
  }
  return Array.from({ length: Math.min(Math.ceil(duration), MAX_SAMPLED_FRAMES) }, (_, second) => second);
}

function abortError() {
  const error = new Error("The video check was cancelled.");
  error.name = "AbortError";
  return error;
}

function seekTo(video, timestamp, signal) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
    };
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Could not read the video frame."));
    };
    const onAbort = () => {
      cleanup();
      reject(abortError());
    };

    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
      return;
    }
    try {
      video.currentTime = timestamp;
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

function frameBlob(canvas, signal) {
  return new Promise((resolve, reject) => {
    const cleanup = () => signal?.removeEventListener("abort", onAbort);
    const onAbort = () => {
      cleanup();
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
      return;
    }
    try {
      canvas.toBlob((blob) => {
        cleanup();
        if (!blob) {
          reject(new Error("Could not encode the video frame."));
          return;
        }
        resolve(blob);
      }, "image/jpeg");
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

export async function extractVideoFrames(file, { signal } = {}) {
  const video = document.createElement("video");
  const objectUrl = URL.createObjectURL(file);

  try {
    video.preload = "auto";
    await new Promise((resolve, reject) => {
      const cleanup = () => {
        video.removeEventListener("loadeddata", onLoaded);
        video.removeEventListener("error", onError);
        signal?.removeEventListener("abort", onAbort);
      };
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error("Could not read the video file."));
      };
      const onAbort = () => {
        cleanup();
        reject(abortError());
      };
      video.addEventListener("loadeddata", onLoaded, { once: true });
      video.addEventListener("error", onError, { once: true });
      signal?.addEventListener("abort", onAbort, { once: true });
      if (signal?.aborted) onAbort();
      else video.src = objectUrl;
    });

    const timestamps = getFrameTimestamps(video.duration);
    const { videoWidth: width, videoHeight: height } = video;
    if (!width || !height) throw new Error("Could not read the video dimensions.");

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not create a canvas context.");

    const frames = [];
    for (const timestamp of timestamps) {
      if (signal?.aborted) throw abortError();
      if (timestamp > 0) await seekTo(video, timestamp, signal);
      context.drawImage(video, 0, 0, width, height);
      frames.push({ timestamp, blob: await frameBlob(canvas, signal) });
    }
    return frames;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
