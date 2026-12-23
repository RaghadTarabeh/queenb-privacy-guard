const MAX_VIDEO_DURATION_SECONDS = 15;

export function getFrameTimestamps(duration) {
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("The video has no readable duration.");
  }
  if (duration > MAX_VIDEO_DURATION_SECONDS) {
    throw new Error("Videos longer than 15 seconds are not supported.");
  }
  return Array.from({ length: Math.ceil(duration) }, (_, second) => second);
}

function seekTo(video, timestamp) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Could not read the video frame."));
    };

    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    try {
      video.currentTime = timestamp;
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}

function frameBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Could not encode the video frame."));
        return;
      }
      resolve(blob);
    }, "image/jpeg");
  });
}

export async function extractVideoFrames(file) {
  const video = document.createElement("video");
  const objectUrl = URL.createObjectURL(file);

  try {
    video.preload = "auto";
    await new Promise((resolve, reject) => {
      video.addEventListener("loadeddata", resolve, { once: true });
      video.addEventListener("error", () => reject(new Error("Could not read the video file.")), { once: true });
      video.src = objectUrl;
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
      if (timestamp > 0) await seekTo(video, timestamp);
      context.drawImage(video, 0, 0, width, height);
      frames.push({ timestamp, blob: await frameBlob(canvas) });
    }
    return frames;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
