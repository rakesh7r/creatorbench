/** Load a detached local video with a decoded first frame and a finite timeline. */
export async function loadLocalVideo(url: string, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const video = document.createElement("video");
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const timeout = window.setTimeout(() => listeners.abort(new Error("Timed out reading video frames.")), 15_000);

  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error("Cannot decode this video. Try an H.264 MP4 or a WebM clip."));
      signal?.addEventListener("abort", () => reject(signal.reason), options);
      listeners.signal.addEventListener("abort", () => reject(listeners.signal.reason), { once: true });
      video.addEventListener("error", fail, options);
      video.addEventListener("loadeddata", () => {
        if (!video.videoWidth || !video.videoHeight) return fail();
        if (Number.isFinite(video.duration) && video.duration > 0) return resolve();
        // Browser recordings often lack a duration header. Seek beyond EOF
        // to discover the last timestamp, then wait for the first frame again.
        video.addEventListener("seeked", () => {
          if (!Number.isFinite(video.duration) || video.duration <= 0) return fail();
          video.addEventListener("seeked", () => resolve(), { ...options, once: true });
          video.currentTime = 0;
        }, { ...options, once: true });
        video.currentTime = 1e10;
      }, { ...options, once: true });
      video.src = url;
    });
    return video;
  } catch (error) {
    video.removeAttribute("src");
    video.load();
    throw error;
  } finally {
    window.clearTimeout(timeout);
    listeners.abort();
  }
}
