const $ = (id) => document.getElementById(id);
const form = $("uploadForm");
const fileInput = $("videoFile");
const dropzone = $("dropzone");
const runButton = $("runButton");
const progressBlock = $("progressBlock");
const resultVideo = $("resultVideo");

async function refreshModelStatus() {
  try {
    const response = await fetch("/api/model/status");
    const status = await response.json();
    if (!response.ok) throw new Error(status.detail || "Service unavailable");
    $("modelStatus").textContent = status.model_loaded
      ? "Model loaded and ready · ONNX Runtime CPU"
      : "Service online · model loads on first run or warm-up";
  } catch {
    $("modelStatus").textContent = "Cloud service unavailable";
  }
}

$("warmupButton").addEventListener("click", async () => {
  const button = $("warmupButton");
  button.disabled = true;
  $("modelStatus").textContent = "Loading and verifying YOLOX-Nano…";
  try {
    const response = await fetch("/api/model/warmup", { method: "POST" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.detail || "Model initialisation failed");
    $("modelStatus").textContent =
      "Model ready · " + result.runtime + " · " + result.input_size.join(" × ");
    button.textContent = "Model ready";
  } catch (error) {
    $("modelStatus").textContent = error.message;
    button.disabled = false;
  }
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  $("fileName").textContent = file.name;
  runButton.disabled = false;
});

for (const eventName of ["dragenter", "dragover"]) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add("dragging");
  });
}
for (const eventName of ["dragleave", "drop"]) {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove("dragging");
  });
}
dropzone.addEventListener("drop", (event) => {
  const file = event.dataTransfer?.files?.[0];
  if (!file) return;
  const transfer = new DataTransfer();
  transfer.items.add(file);
  fileInput.files = transfer.files;
  fileInput.dispatchEvent(new Event("change"));
});

function setProgress(value, message, label = "PROCESSING") {
  progressBlock.hidden = false;
  $("jobLabel").textContent = label;
  $("progressValue").textContent = value + "%";
  $("progressBar").style.width = value + "%";
  $("progressMessage").textContent = message;
}

function showError(message) {
  $("resultState").textContent = "FAILED";
  $("progressMessage").textContent = message;
  $("jobLabel").textContent = "JOB FAILED";
  $("progressValue").textContent = "—";
  runButton.disabled = false;
  runButton.querySelector("span").textContent = "Try another video";
}

async function pollJob(jobId) {
  for (;;) {
    const response = await fetch("/api/jobs/" + jobId);
    const job = await response.json();
    if (!response.ok) throw new Error(job.detail || "Unable to read job status.");
    setProgress(job.progress ?? 0, "Cloud worker status: " + job.status + ".", job.status.toUpperCase());
    if (job.status === "completed") return job;
    if (job.status === "failed") throw new Error(job.error || "Video processing failed.");
    await new Promise((resolve) => setTimeout(resolve, 1300));
  }
}

function showResults(payload) {
  const summary = payload.summary;
  $("detectionsTotal").textContent = summary.detections_total;
  $("maxPeople").textContent = summary.max_pedestrians_in_frame;
  $("trackCount").textContent = summary.unique_temporary_tracks;
  $("latency").textContent = summary.average_inference_ms_per_frame + " ms";
  $("reportMeta").textContent =
    summary.model + " · " + summary.frames_processed + " sampled frames · " +
    summary.source_duration_seconds + "s source clip · " +
    summary.processing_wall_time_seconds + "s processing time · " +
    summary.inference_sample_fps + " sampled FPS";
  $("jsonOutput").textContent = JSON.stringify(payload.detections_by_frame, null, 2);
  $("downloadVideo").href = payload.annotated_video_url;
  resultVideo.src = payload.annotated_video_url + "?t=" + Date.now();
  resultVideo.hidden = false;
  $("videoFrame").querySelector(".empty-preview")?.remove();
  $("resultsPanel").hidden = false;
  $("resultState").textContent = "VIDEO READY";
  $("resultState").classList.add("good");
  setProgress(100, "YOLOX inference, tracking and video annotation completed.", "COMPLETED");
  runButton.disabled = false;
  runButton.querySelector("span").textContent = "Analyse another clip";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = fileInput.files?.[0];
  if (!file) return;
  if (file.size > 25 * 1024 * 1024) {
    showError("The file exceeds the 25 MB upload limit.");
    return;
  }
  runButton.disabled = true;
  runButton.querySelector("span").textContent = "Uploading…";
  $("resultState").textContent = "UPLOADING";
  $("resultsPanel").hidden = true;
  resultVideo.hidden = true;
  resultVideo.removeAttribute("src");
  setProgress(0, "Uploading video to the AUVRON cloud service…", "UPLOADING");

  try {
    const body = new FormData();
    body.append("file", file);
    const response = await fetch("/api/jobs", { method: "POST", body });
    const job = await response.json();
    if (!response.ok) throw new Error(job.detail || "Upload failed.");
    runButton.querySelector("span").textContent = "Processing in cloud…";
    setProgress(1, "Video accepted. Initialising YOLOX if required.", "QUEUED");
    await pollJob(job.job_id);
    const resultResponse = await fetch("/api/jobs/" + job.job_id + "/results");
    const payload = await resultResponse.json();
    if (!resultResponse.ok) throw new Error(payload.detail || "Could not retrieve results.");
    showResults(payload);
    refreshModelStatus();
  } catch (error) {
    showError(error?.message || "An unexpected error occurred.");
  }
});

refreshModelStatus();