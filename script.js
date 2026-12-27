/* ==========================================================================
   DocuVerify — AI-Based Fake Document Detection & Verification System
   Pure Vanilla JavaScript (Beginner-Friendly & Fully Commented)
   ========================================================================== */

"use strict";

/* --------------------------------------------------------------------------
   1. APPLICATION STATE & SESSION STORAGE KEY
   -------------------------------------------------------------------------- */
const STORAGE_KEY = "docuverify_session_stats_v1";

let currentFile = null;         // Holds the active File object (or synthetic sample info)
let currentFileBytes = null;    // Holds first 64KB Uint8Array for metadata signature check
let currentReport = null;       // Holds the latest analysis report for download/export
let isAnalyzing = false;        // Prevents duplicate concurrent runs

// Offscreen working canvas containing the rendered image/PDF page at full resolution
const workingCanvas = document.createElement("canvas");
const workingCtx = workingCanvas.getContext("2d", { willReadFrequently: true });

/* --------------------------------------------------------------------------
   2. DOM ELEMENT REFERENCES
   -------------------------------------------------------------------------- */
const mobileMenuBtn = document.getElementById("mobileMenuBtn");
const mobileNav = document.getElementById("mobileNav");
const heroSampleBtn = document.getElementById("heroSampleBtn");

const docTypeSelect = document.getElementById("docTypeSelect");
const dropZone = document.getElementById("dropZone");
const fileInput = document.getElementById("fileInput");
const browseBtn = document.getElementById("browseBtn");

const samplePanBtn = document.getElementById("samplePanBtn");
const sampleMarksheetBtn = document.getElementById("sampleMarksheetBtn");
const sampleAadhaarBtn = document.getElementById("sampleAadhaarBtn");

const previewEmpty = document.getElementById("previewEmpty");
const previewContainer = document.getElementById("previewContainer");
const previewImageCanvas = document.getElementById("previewImageCanvas");
const fileNameDisplay = document.getElementById("fileNameDisplay");
const fileSizeDisplay = document.getElementById("fileSizeDisplay");
const fileMetaDisplay = document.getElementById("fileMetaDisplay");
const changeFileBtn = document.getElementById("changeFileBtn");
const removeFileBtn = document.getElementById("removeFileBtn");
const analyzeBtn = document.getElementById("analyzeBtn");

const progressPanel = document.getElementById("progressPanel");
const progressStatusText = document.getElementById("progressStatusText");
const progressPercentText = document.getElementById("progressPercentText");
const progressBarFill = document.getElementById("progressBarFill");

const resultEmptyState = document.getElementById("resultEmptyState");
const resultContent = document.getElementById("resultContent");
const statusBanner = document.getElementById("statusBanner");
const statusIcon = document.getElementById("statusIcon");
const statusBadgeText = document.getElementById("statusBadgeText");
const statusDescription = document.getElementById("statusDescription");

const riskScoreValue = document.getElementById("riskScoreValue");
const riskGaugeFill = document.getElementById("riskGaugeFill");
const riskScoreLabel = document.getElementById("riskScoreLabel");

const detectedTypeValue = document.getElementById("detectedTypeValue");
const ocrConfidenceValue = document.getElementById("ocrConfidenceValue");
const elaVarianceValue = document.getElementById("elaVarianceValue");
const fileSoftwareValue = document.getElementById("fileSoftwareValue");

const findingsList = document.getElementById("findingsList");
const extractedFieldsGrid = document.getElementById("extractedFieldsGrid");
const ocrRawText = document.getElementById("ocrRawText");
const copyOcrBtn = document.getElementById("copyOcrBtn");
const elaCanvas = document.getElementById("elaCanvas");
const elaMetricsSummary = document.getElementById("elaMetricsSummary");
const edgeCanvas = document.getElementById("edgeCanvas");
const edgeMetricsSummary = document.getElementById("edgeMetricsSummary");

const downloadReportBtn = document.getElementById("downloadReportBtn");
const printReportBtn = document.getElementById("printReportBtn");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

const contactForm = document.getElementById("contactForm");
const contactFeedback = document.getElementById("contactFeedback");

/* --------------------------------------------------------------------------
   3. INITIALIZATION & EVENT LISTENERS
   -------------------------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
  // Configure PDF.js worker if library loaded
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  // Load saved session statistics into UI
  renderDashboardStats();

  // Mobile Menu Toggle
  mobileMenuBtn.addEventListener("click", () => {
    const isHidden = mobileNav.hasAttribute("hidden");
    if (isHidden) {
      mobileNav.removeAttribute("hidden");
      mobileMenuBtn.setAttribute("aria-expanded", "true");
    } else {
      mobileNav.setAttribute("hidden", "");
      mobileMenuBtn.setAttribute("aria-expanded", "false");
    }
  });

  // Close mobile menu when a link is clicked
  document.querySelectorAll(".mobile-nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      mobileNav.setAttribute("hidden", "");
      mobileMenuBtn.setAttribute("aria-expanded", "false");
    });
  });

  // Hero "Try Built-In Sample" button
  heroSampleBtn.addEventListener("click", () => {
    document.getElementById("verify").scrollIntoView({ behavior: "smooth" });
    loadSyntheticSample("aadhaar_tampered");
  });

  // File Browse & Drag-and-Drop Handlers
  browseBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  dropZone.addEventListener("click", () => fileInput.click());

  dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
  });

  dropZone.addEventListener("dragleave", () => {
    dropZone.classList.remove("drag-over");
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleUploadedFile(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files.length > 0) {
      handleUploadedFile(fileInput.files[0]);
    }
  });

  changeFileBtn.addEventListener("click", () => fileInput.click());
  removeFileBtn.addEventListener("click", resetDocumentWorkspace);

  // Sample Demo Buttons
  samplePanBtn.addEventListener("click", () => loadSyntheticSample("pan_clean"));
  sampleMarksheetBtn.addEventListener("click", () => loadSyntheticSample("marksheet_suspicious"));
  sampleAadhaarBtn.addEventListener("click", () => loadSyntheticSample("aadhaar_tampered"));

  // Main Analysis Button
  analyzeBtn.addEventListener("click", runFullVerificationPipeline);

  // Inspection Tabs (OCR | ELA | Edge)
  document.querySelectorAll(".inspect-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchInspectionTab(tab.dataset.tab));
  });

  // Copy OCR Text Button
  copyOcrBtn.addEventListener("click", () => {
    if (!ocrRawText.textContent) return;
    navigator.clipboard.writeText(ocrRawText.textContent).then(() => {
      copyOcrBtn.textContent = "Copied!";
      setTimeout(() => {
        copyOcrBtn.textContent = "Copy Text";
      }, 1500);
    });
  });

  // Download & Print Report Buttons
  downloadReportBtn.addEventListener("click", downloadTextReport);
  printReportBtn.addEventListener("click", () => window.print());

  // Clear Dashboard Session Data
  clearHistoryBtn.addEventListener("click", () => {
    sessionStorage.removeItem(STORAGE_KEY);
    renderDashboardStats();
  });

  // Contact Form Validation & Confirmation
  contactForm.addEventListener("submit", handleContactSubmit);
});

/* --------------------------------------------------------------------------
   4. FILE HANDLING & PREVIEW (Images + PDFs via PDF.js)
   -------------------------------------------------------------------------- */
async function handleUploadedFile(file) {
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "application/pdf"];
  const ext = file.name.split(".").pop().toLowerCase();
  const allowedExt = ["jpg", "jpeg", "png", "pdf"];

  if (!allowedTypes.includes(file.type) && !allowedExt.includes(ext)) {
    showTemporaryMessage("Unsupported file format. Please upload PDF, JPG, JPEG, or PNG.", "error");
    return;
  }

  currentFile = {
    name: file.name,
    size: file.size,
    type: file.type || (ext === "pdf" ? "application/pdf" : "image/" + ext),
    isSample: false,
    injectedSoftware: null
  };

  // Read first 64 KB bytes to inspect file metadata / editing software tags
  const headerSlice = file.slice(0, 65536);
  const buffer = await headerSlice.arrayBuffer();
  currentFileBytes = new Uint8Array(buffer);

  try {
    if (currentFile.type === "application/pdf" || ext === "pdf") {
      await renderPdfToWorkingCanvas(file);
    } else {
      await renderImageToWorkingCanvas(file);
    }
    displayPreviewFromWorkingCanvas();
  } catch (err) {
    console.error("Preview load failed:", err);
    showTemporaryMessage("Could not read this document file. Please try another file.", "error");
  }
}

function renderImageToWorkingCanvas(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Scale down ultra-huge camera photos to max 1400px wide for fast OCR & ELA
        const maxDim = 1400;
        let targetW = img.naturalWidth;
        let targetH = img.naturalHeight;
        if (targetW > maxDim) {
          const ratio = maxDim / targetW;
          targetW = maxDim;
          targetH = Math.round(targetH * ratio);
        }
        workingCanvas.width = targetW;
        workingCanvas.height = targetH;
        workingCtx.clearRect(0, 0, targetW, targetH);
        workingCtx.drawImage(img, 0, 0, targetW, targetH);
        resolve();
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function renderPdfToWorkingCanvas(file) {
  if (!window.pdfjsLib) {
    throw new Error("PDF.js library did not load. Check internet connection.");
  }
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const page = await pdf.getPage(1); // Render Page 1 for screening
  const viewport = page.getViewport({ scale: 2.0 });

  workingCanvas.width = Math.round(viewport.width);
  workingCanvas.height = Math.round(viewport.height);

  await page.render({
    canvasContext: workingCtx,
    viewport: viewport
  }).promise;

  currentFile.pageCount = pdf.numPages;
}

function displayPreviewFromWorkingCanvas() {
  previewEmpty.hidden = true;
  previewContainer.hidden = false;

  // Draw working canvas onto visible preview canvas
  previewImageCanvas.width = workingCanvas.width;
  previewImageCanvas.height = workingCanvas.height;
  const previewCtx = previewImageCanvas.getContext("2d");
  previewCtx.drawImage(workingCanvas, 0, 0);

  fileNameDisplay.textContent = currentFile.name;
  fileSizeDisplay.textContent = formatBytes(currentFile.size);
  const pageNote = currentFile.pageCount ? ` · Page 1/${currentFile.pageCount}` : "";
  fileMetaDisplay.textContent = `${workingCanvas.width} × ${workingCanvas.height} px${pageNote}`;
}

function resetDocumentWorkspace() {
  currentFile = null;
  currentFileBytes = null;
  currentReport = null;
  fileInput.value = "";
  previewContainer.hidden = true;
  previewEmpty.hidden = false;
  progressPanel.hidden = true;
  resultContent.hidden = true;
  resultEmptyState.hidden = false;
  downloadReportBtn.disabled = true;
  printReportBtn.disabled = true;
}

/* --------------------------------------------------------------------------
   5. SYNTHETIC TEST DOCUMENT GENERATOR (For Offline / Teacher Demos)
   Generates real images on canvas with real OCR text & real pixel artifacts
   -------------------------------------------------------------------------- */
function loadSyntheticSample(sampleType) {
  const w = 920;
  const h = 580;
  workingCanvas.width = w;
  workingCanvas.height = h;
  const ctx = workingCanvas.getContext("2d");

  // Fill clean paper/card backdrop
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, w, h);

  // Subtle card border
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  if (sampleType === "pan_clean") {
    docTypeSelect.value = "pan";
    // Header Strip
    ctx.fillStyle = "#1e3a8a";
    ctx.fillRect(24, 24, w - 48, 88);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 28px Arial, sans-serif";
    ctx.fillText("INCOME TAX DEPARTMENT", 54, 68);
    ctx.font = "bold 22px Arial, sans-serif";
    ctx.fillText("GOVT. OF INDIA · PERMANENT ACCOUNT NUMBER", 54, 98);

    // Body text (uniform typography & alignment)
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 20px Arial, sans-serif";
    ctx.fillText("PERMANENT ACCOUNT NUMBER (PAN)", 54, 165);
    ctx.font = "bold 36px Courier New, monospace";
    ctx.fillStyle = "#1d4ed8";
    ctx.fillText("ABCDE1234F", 54, 212);

    ctx.fillStyle = "#0f172a";
    ctx.font = "18px Arial, sans-serif";
    ctx.fillText("NAME", 54, 275);
    ctx.font = "bold 24px Arial, sans-serif";
    ctx.fillText("ROHAN KULKARNI", 54, 305);

    ctx.font = "18px Arial, sans-serif";
    ctx.fillText("FATHER NAME", 54, 360);
    ctx.font = "bold 24px Arial, sans-serif";
    ctx.fillText("SURESH KULKARNI", 54, 390);

    ctx.font = "18px Arial, sans-serif";
    ctx.fillText("DATE OF BIRTH", 54, 445);
    ctx.font = "bold 24px Arial, sans-serif";
    ctx.fillText("14/08/2003", 54, 475);

    // Photo box placeholder (vector portrait silhouette)
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(660, 150, 190, 220);
    ctx.fillStyle = "#64748b";
    ctx.beginPath();
    ctx.arc(755, 225, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(700, 275, 110, 75);

    ctx.fillStyle = "#475569";
    ctx.font = "15px Arial, sans-serif";
    ctx.fillText("SAMPLE DOCUMENT FOR ACADEMIC DEMO ONLY", 54, 530);

    currentFile = {
      name: "sample_pan_clean.png",
      size: 142800,
      type: "image/png",
      isSample: true,
      injectedSoftware: null
    };
    currentFileBytes = new Uint8Array(0);
  } else if (sampleType === "marksheet_suspicious") {
    docTypeSelect.value = "marksheet";
    ctx.fillStyle = "#0f2957";
    ctx.fillRect(24, 24, w - 48, 86);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 28px Arial, sans-serif";
    ctx.fillText("STATE UNIVERSITY STATEMENT OF MARKS", 54, 76);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 22px Arial, sans-serif";
    ctx.fillText("CANDIDATE NAME: ANANYA VERMA", 54, 160);
    ctx.font = "20px Arial, sans-serif";
    ctx.fillText("PROGRAM: B.SC. COMPUTER SCIENCE", 54, 195);
    // Notice: Missing Roll Number & inconsistent oversized grade font!
    ctx.fillText("SUBJECT 1: DATA STRUCTURES       MARKS OBTAINED: 78 / 100", 54, 275);
    ctx.fillText("SUBJECT 2: DATABASE SYSTEMS      MARKS OBTAINED: 81 / 100", 54, 325);

    // Deliberately pasted mismatched block (different background shade + huge font height)
    ctx.fillStyle = "#eef2ff";
    ctx.fillRect(50, 348, 760, 58);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 38px Times New Roman, serif";
    ctx.fillText("SUBJECT 3: AI SYSTEMS     99 / 100", 56, 392);

    ctx.font = "20px Arial, sans-serif";
    ctx.fillText("RESULT: PASS   CGPA: 9.2", 54, 465);
    ctx.fillStyle = "#64748b";
    ctx.font = "15px Arial, sans-serif";
    ctx.fillText("SAMPLE DOCUMENT FOR ACADEMIC DEMO ONLY", 54, 530);

    currentFile = {
      name: "sample_marksheet_suspicious.png",
      size: 168400,
      type: "image/png",
      isSample: true,
      injectedSoftware: null
    };
    currentFileBytes = new Uint8Array(0);
  } else {
    // Tampered Aadhaar Sample: invalid 10-digit ID + localized high-frequency spliced patch + software tag
    docTypeSelect.value = "aadhaar";
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(24, 24, w - 48, 82);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 27px Arial, sans-serif";
    ctx.fillText("UNIQUE IDENTIFICATION AUTHORITY · GOVERNMENT OF INDIA", 48, 74);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 22px Arial, sans-serif";
    ctx.fillText("NAME: VIKRAM MEHTA", 54, 165);
    ctx.font = "20px Arial, sans-serif";
    ctx.fillText("GENDER: MALE", 54, 205);
    ctx.fillText("DOB: 19/05/1998", 54, 245);

    // Create a genuine pixel-level spliced patch with strong JPEG-like noise & sharpness contrast
    const patchX = 48;
    const patchY = 290;
    const patchW = 540;
    const patchH = 110;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(patchX, patchY, patchW, patchH);

    // Draw text inside patch
    ctx.fillStyle = "#000000";
    ctx.font = "bold 36px Courier New, monospace";
    // Invalid Aadhaar (only 10 digits instead of 12 digits!)
    ctx.fillText("4821 9034 12", 68, 358);

    // Inject localized compression/noise artifacts ONLY in the pasted patch so ELA & Edge map catch it!
    const patchData = ctx.getImageData(patchX, patchY, patchW, patchH);
    for (let y = 0; y < patchH; y++) {
      for (let x = 0; x < patchW; x++) {
        const idx = (y * patchW + x) * 4;
        // High-frequency 8x8 block ringing noise typical of spliced JPEG re-saves
        const ring = ((x % 8 === 0) || (y % 8 === 0)) ? -26 : ((x + y) % 3 === 0 ? 18 : -12);
        patchData.data[idx] = clampByte(patchData.data[idx] + ring);
        patchData.data[idx + 1] = clampByte(patchData.data[idx + 1] + ring);
        patchData.data[idx + 2] = clampByte(patchData.data[idx + 2] + ring);
      }
    }
    ctx.putImageData(patchData, patchX, patchY);

    // Photo box
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(660, 145, 190, 220);
    ctx.fillStyle = "#64748b";
    ctx.beginPath();
    ctx.arc(755, 220, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(700, 270, 110, 75);

    ctx.fillStyle = "#475569";
    ctx.font = "15px Arial, sans-serif";
    ctx.fillText("SAMPLE TAMPERED DOCUMENT FOR ACADEMIC DEMO ONLY", 54, 530);

    currentFile = {
      name: "sample_aadhaar_tampered.png",
      size: 194500,
      type: "image/png",
      isSample: true,
      injectedSoftware: "Adobe Photoshop (Simulated EXIF Header)"
    };
    currentFileBytes = new TextEncoder().encode("...EXIF Software: Adobe Photoshop 24.0...");
  }

  displayPreviewFromWorkingCanvas();
}

/* --------------------------------------------------------------------------
   6. MAIN VERIFICATION PIPELINE
   -------------------------------------------------------------------------- */
async function runFullVerificationPipeline() {
  if (!currentFile || isAnalyzing) return;

  isAnalyzing = true;
  analyzeBtn.disabled = true;
  progressPanel.hidden = false;
  updateProgress("Step 1/4: Scanning file metadata and pixel structure...", 12);

  try {
    // 1. Scan raw bytes for editing software signatures
    const softwareMatch = scanFileMetadata(currentFileBytes, currentFile.injectedSoftware);

    // 2. Run Error Level Analysis (ELA) on Canvas
    updateProgress("Step 2/4: Computing JPEG Error Level Analysis (ELA)...", 28);
    const elaResult = await computeErrorLevelAnalysis(workingCanvas, elaCanvas);

    // 3. Run Edge & High-Pass Noise Variance Analysis on Canvas
    updateProgress("Step 3/4: Analyzing edge & sharpness discontinuities...", 45);
    const edgeResult = computeEdgeNoiseAnalysis(workingCanvas, edgeCanvas);

    // 4. Run OCR Text Extraction with Tesseract.js
    updateProgress("Step 4/4: Running Tesseract.js OCR text extraction...", 60);
    const ocrData = await runTesseractOCR(workingCanvas);

    updateProgress("Finalizing heuristic risk report...", 96);

    // 5. Evaluate Document Type, Mandatory Fields, Formatting & Risk Score
    const evaluation = evaluateDocumentForensics({
      ocrData,
      elaResult,
      edgeResult,
      softwareMatch,
      selectedType: docTypeSelect.value,
      canvasWidth: workingCanvas.width,
      canvasHeight: workingCanvas.height
    });

    // 6. Render Verification Dashboard
    renderVerificationReport(evaluation, ocrData, elaResult, edgeResult, softwareMatch);

    // 7. Save to Session Dashboard History
    saveAnalysisToSession({
      fileName: currentFile.name,
      docType: evaluation.resolvedTypeLabel,
      riskScore: evaluation.riskScore,
      status: evaluation.status,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });

    updateProgress("Analysis complete.", 100);
    setTimeout(() => {
      progressPanel.hidden = true;
    }, 650);
  } catch (err) {
    console.error("Verification error:", err);
    updateProgress("Analysis failed: " + err.message, 0);
  } finally {
    isAnalyzing = false;
    analyzeBtn.disabled = false;
  }
}

/* --------------------------------------------------------------------------
   7. REAL FORENSIC TECHNIQUES (Metadata, ELA, Edge/Noise, OCR)
   -------------------------------------------------------------------------- */

/**
 * Inspects file binary header bytes for common photo/PDF editor signatures.
 */
function scanFileMetadata(bytes, simulatedTag) {
  if (simulatedTag) return simulatedTag;
  if (!bytes || bytes.length === 0) return "None Detected";

  const decoder = new TextDecoder("latin1");
  const headerText = decoder.decode(bytes).toLowerCase();

  const knownEditors = [
    { key: "photoshop", label: "Adobe Photoshop" },
    { key: "illustrator", label: "Adobe Illustrator" },
    { key: "gimp", label: "GIMP Image Editor" },
    { key: "canva", label: "Canva" },
    { key: "picsart", label: "PicsArt" },
    { key: "snapseed", label: "Snapseed" },
    { key: "pixlr", label: "Pixlr" },
    { key: "ilovepdf", label: "iLovePDF" },
    { key: "sejda", label: "Sejda PDF Editor" },
    { key: "paint.net", label: "Paint.NET" }
  ];

  for (const editor of knownEditors) {
    if (headerText.includes(editor.key)) {
      return editor.label;
    }
  }
  return "None Detected";
}

/**
 * Error Level Analysis (ELA):
 * Re-compresses the image at 90% JPEG quality, then computes per-pixel
 * RGB differences against the original canvas. Pasted/edited areas often show
 * localized compression error spikes compared to the surrounding document.
 */
function computeErrorLevelAnalysis(sourceCanvas, targetCanvas) {
  return new Promise((resolve) => {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    targetCanvas.width = w;
    targetCanvas.height = h;

    const srcCtx = sourceCanvas.getContext("2d", { willReadFrequently: true });
    const srcData = srcCtx.getImageData(0, 0, w, h).data;

    const reencodedUrl = sourceCanvas.toDataURL("image/jpeg", 0.9);
    const tempImg = new Image();
    tempImg.onload = () => {
      const offCanvas = document.createElement("canvas");
      offCanvas.width = w;
      offCanvas.height = h;
      const offCtx = offCanvas.getContext("2d", { willReadFrequently: true });
      offCtx.drawImage(tempImg, 0, 0);
      const cmpData = offCtx.getImageData(0, 0, w, h).data;

      const outCtx = targetCanvas.getContext("2d");
      const outImg = outCtx.createImageData(w, h);
      const outPixels = outImg.data;

      // Divide image into 8x8 grid of blocks to measure localized error variance
      const gridCols = 8;
      const gridRows = 8;
      const blockSums = new Float64Array(gridCols * gridRows);
      const blockCounts = new Uint32Array(gridCols * gridRows);

      let totalError = 0;
      const pixelCount = w * h;

      for (let y = 0; y < h; y++) {
        const by = Math.min(gridRows - 1, Math.floor((y / h) * gridRows));
        for (let x = 0; x < w; x++) {
          const bx = Math.min(gridCols - 1, Math.floor((x / w) * gridCols));
          const idx = (y * w + x) * 4;

          const dr = Math.abs(srcData[idx] - cmpData[idx]);
          const dg = Math.abs(srcData[idx + 1] - cmpData[idx + 1]);
          const db = Math.abs(srcData[idx + 2] - cmpData[idx + 2]);
          const diff = (dr + dg + db) / 3;

          totalError += diff;
          const bIdx = by * gridCols + bx;
          blockSums[bIdx] += diff;
          blockCounts[bIdx]++;

          // Amplify difference 15x into a clear blue/amber/red forensic heatmap
          const amp = Math.min(255, diff * 15);
          outPixels[idx] = amp > 90 ? amp : Math.round(amp * 0.35);
          outPixels[idx + 1] = amp > 150 ? Math.round(amp * 0.45) : Math.round(amp * 0.75);
          outPixels[idx + 2] = amp < 80 ? Math.min(255, amp + 45) : 40;
          outPixels[idx + 3] = 255;
        }
      }

      outCtx.putImageData(outImg, 0, 0);

      const globalMean = totalError / Math.max(1, pixelCount);
      const blockMeans = [];
      for (let i = 0; i < blockSums.length; i++) {
        if (blockCounts[i] > 0) {
          blockMeans.push(blockSums[i] / blockCounts[i]);
        }
      }

      const maxBlock = Math.max(...blockMeans);
      const spikeRatio = maxBlock / Math.max(globalMean, 0.75);

      resolve({
        globalMean: Number(globalMean.toFixed(2)),
        maxBlock: Number(maxBlock.toFixed(2)),
        spikeRatio: Number(spikeRatio.toFixed(2))
      });
    };
    tempImg.src = reencodedUrl;
  });
}

/**
 * Laplacian Edge & High-Pass Noise Variance:
 * Detects localized sharpness jumps or rectangular cut-and-paste artifacts.
 */
function computeEdgeNoiseAnalysis(sourceCanvas, targetCanvas) {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  targetCanvas.width = w;
  targetCanvas.height = h;

  const srcCtx = sourceCanvas.getContext("2d", { willReadFrequently: true });
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  // Convert to grayscale luminance array
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    gray[i] = 0.299 * srcData[p] + 0.587 * srcData[p + 1] + 0.114 * srcData[p + 2];
  }

  const outCtx = targetCanvas.getContext("2d");
  const outImg = outCtx.createImageData(w, h);
  const outPixels = outImg.data;

  const gridCols = 8;
  const gridRows = 8;
  const blockEnergy = new Float64Array(gridCols * gridRows);
  const blockCounts = new Uint32Array(gridCols * gridRows);

  for (let y = 1; y < h - 1; y++) {
    const by = Math.min(gridRows - 1, Math.floor((y / h) * gridRows));
    for (let x = 1; x < w - 1; x++) {
      const bx = Math.min(gridCols - 1, Math.floor((x / w) * gridCols));
      const pos = y * w + x;

      // 3x3 Laplacian filter
      const lap = Math.abs(
        4 * gray[pos] - gray[pos - 1] - gray[pos + 1] - gray[pos - w] - gray[pos + w]
      );

      const bIdx = by * gridCols + bx;
      blockEnergy[bIdx] += lap;
      blockCounts[bIdx]++;

      const p = pos * 4;
      const val = Math.min(255, lap * 2.5);
      outPixels[p] = Math.round(val * 0.2);
      outPixels[p + 1] = Math.round(val * 0.78);
      outPixels[p + 2] = Math.min(255, Math.round(val * 1.15));
      outPixels[p + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);

  const blockMeans = [];
  for (let i = 0; i < blockEnergy.length; i++) {
    if (blockCounts[i] > 0) {
      blockMeans.push(blockEnergy[i] / blockCounts[i]);
    }
  }

  const sorted = [...blockMeans].sort((a, b) => a - b);
  const medianNoise = sorted[Math.floor(sorted.length / 2)] || 1;
  const maxNoise = sorted[sorted.length - 1] || 1;
  const noiseAnomalyRatio = maxNoise / Math.max(medianNoise, 1.5);

  return {
    medianNoise: Number(medianNoise.toFixed(2)),
    maxNoise: Number(maxNoise.toFixed(2)),
    noiseAnomalyRatio: Number(noiseAnomalyRatio.toFixed(2))
  };
}

/**
 * Runs Tesseract.js OCR on the working canvas.
 */
async function runTesseractOCR(canvas) {
  if (!window.Tesseract) {
    throw new Error("Tesseract.js OCR library is unavailable. Ensure internet access for CDN.");
  }

  const result = await window.Tesseract.recognize(canvas, "eng", {
    logger: (msg) => {
      if (msg.status === "recognizing text" && typeof msg.progress === "number") {
        const pct = Math.round(60 + msg.progress * 34);
        updateProgress(`Step 4/4: Extracting text via OCR (${Math.round(msg.progress * 100)}%)...`, pct);
      }
    }
  });

  return {
    text: (result.data.text || "").trim(),
    confidence: Math.round(result.data.confidence || 0),
    words: result.data.words || [],
    lines: result.data.lines || []
  };
}

/* --------------------------------------------------------------------------
   8. DOCUMENT TYPE IDENTIFICATION & TAMPERING HEURISTICS
   -------------------------------------------------------------------------- */
const DOC_PROFILES = {
  aadhaar: {
    label: "Aadhaar Card",
    keywords: ["aadhaar", "uidai", "unique identification", "government of india", "mera aadhaar", "dob", "year of birth"],
    idRegex: /\b\d{4}\s?\d{4}\s?\d{4}\b/,
    idLabel: "12-Digit Aadhaar Number"
  },
  pan: {
    label: "PAN Card",
    keywords: ["income tax", "permanent account number", "govt. of india", "government of india", "father"],
    idRegex: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/,
    idLabel: "10-Character PAN Number"
  },
  passport: {
    label: "Passport",
    keywords: ["passport", "republic of india", "nationality", "place of birth", "date of expiry", "given name", "surname"],
    idRegex: /\b[A-Z][0-9]{7}\b/,
    idLabel: "Passport Number"
  },
  license: {
    label: "Driving License",
    keywords: ["driving licence", "driving license", "motor vehicles", "transport", "validity", "dl no", "cov"],
    idRegex: /\b[A-Z]{2}[-\s]?\d{2}[-\s]?\d{4,11}\b/,
    idLabel: "Driving License Number"
  },
  marksheet: {
    label: "Academic Marksheet",
    keywords: ["marksheet", "statement of marks", "university", "board", "roll no", "sgpa", "cgpa", "subject", "marks obtained", "result"],
    idRegex: /\b(roll|reg|seat|enrollment)\s*(no|number)?[:\s-]*[A-Z0-9-]{4,14}\b/i,
    idLabel: "Roll / Registration Number"
  },
  other: {
    label: "Other Identity Document",
    keywords: ["identity", "card", "name", "date", "number", "authority"],
    idRegex: /\b[A-Z0-9-]{6,16}\b/,
    idLabel: "Document Identifier"
  }
};

function detectDocumentTypeFromText(text) {
  const lower = text.toLowerCase();
  let bestType = "other";
  let bestScore = 0;

  for (const [key, profile] of Object.entries(DOC_PROFILES)) {
    if (key === "other") continue;
    let score = 0;
    profile.keywords.forEach((kw) => {
      if (lower.includes(kw)) score += 2;
    });
    if (profile.idRegex.test(text)) score += 4;
    if (score > bestScore) {
      bestScore = score;
      bestType = key;
    }
  }

  return { detectedType: bestType, matchScore: bestScore };
}

function evaluateDocumentForensics({
  ocrData,
  elaResult,
  edgeResult,
  softwareMatch,
  selectedType,
  canvasWidth,
  canvasHeight
}) {
  const findings = [];
  let riskScore = 0;
  const text = ocrData.text || "";
  const lowerText = text.toLowerCase();

  // 1. Identify Document Type
  const { detectedType, matchScore } = detectDocumentTypeFromText(text);
  const resolvedType = selectedType === "auto" ? detectedType : selectedType;
  const profile = DOC_PROFILES[resolvedType] || DOC_PROFILES.other;

  if (selectedType !== "auto" && matchScore >= 4 && detectedType !== selectedType) {
    const pts = 20;
    riskScore += pts;
    findings.push({
      severity: "high",
      title: "Document Type Mismatch",
      detail: `Expected ${DOC_PROFILES[selectedType].label}, but OCR keywords match ${DOC_PROFILES[detectedType].label}.`,
      points: pts
    });
  }

  // 2. OCR Readability & Word Count
  if (text.length < 25 || ocrData.words.length < 5) {
    const pts = 22;
    riskScore += pts;
    findings.push({
      severity: "high",
      title: "Insufficient Readable Document Text",
      detail: `Only ${ocrData.words.length} words extracted. The document may be blurred, obscured, or non-standard.`,
      points: pts
    });
  } else if (ocrData.confidence < 58) {
    const pts = 16;
    riskScore += pts;
    findings.push({
      severity: "medium",
      title: "Low Overall OCR Confidence",
      detail: `Average OCR confidence is ${ocrData.confidence}%, suggesting heavy distortion, compression, or altered characters.`,
      points: pts
    });
  } else {
    findings.push({
      severity: "pass",
      title: "Clear OCR Text Readability",
      detail: `Extracted ${ocrData.words.length} words with ${ocrData.confidence}% average recognition confidence.`,
      points: 0
    });
  }

  // 3. Mandatory Document Number & Field Verification
  const idMatch = text.match(profile.idRegex);
  if (!idMatch && resolvedType !== "other") {
    const pts = 22;
    riskScore += pts;
    findings.push({
      severity: "high",
      title: `Missing or Invalid ${profile.idLabel}`,
      detail: `Expected format for ${profile.label} was not found in extracted text.`,
      points: pts
    });
  } else if (idMatch) {
    findings.push({
      severity: "pass",
      title: `${profile.idLabel} Format Matched`,
      detail: `Detected identifier pattern "${idMatch[0]}" consistent with ${profile.label} formatting.`,
      points: 0
    });
  }

  // Check supporting keywords (Name / Date / Authority)
  const hasDate = /\b(\d{2}[\/.-]\d{2}[\/.-]\d{4}|(19|20)\d{2})\b/.test(text);
  const matchedKeywords = profile.keywords.filter((kw) => lowerText.includes(kw));

  if (resolvedType !== "other" && matchedKeywords.length < 2) {
    const pts = 15;
    riskScore += pts;
    findings.push({
      severity: "medium",
      title: "Missing Mandatory Authority Keywords",
      detail: `Found only ${matchedKeywords.length} expected keyword(s) for ${profile.label}.`,
      points: pts
    });
  }

  if (!hasDate && resolvedType !== "marksheet" && resolvedType !== "other") {
    const pts = 10;
    riskScore += pts;
    findings.push({
      severity: "medium",
      title: "Missing Date of Birth / Validity Date",
      detail: "Standard date pattern (DD/MM/YYYY or Year) could not be verified in OCR output.",
      points: pts
    });
  }

  // 4. Font Size & Line Alignment Consistency Check (from Tesseract line bounding boxes)
  const lineAnomaly = analyzeFontAndAlignment(ocrData.lines);
  if (lineAnomaly.isSuspicious) {
    const pts = 18;
    riskScore += pts;
    findings.push({
      severity: "medium",
      title: "Unusual Font Height or Alignment Shift",
      detail: lineAnomaly.reason,
      points: pts
    });
  } else if (ocrData.lines.length >= 3) {
    findings.push({
      severity: "pass",
      title: "Consistent Typography & Baseline Alignment",
      detail: "Body text line heights and character alignments stay within normal layout variance.",
      points: 0
    });
  }

  // 5. Error Level Analysis (ELA) Localized Tampering Check
  if (elaResult.spikeRatio >= 2.8) {
    const pts = 24;
    riskScore += pts;
    findings.push({
      severity: "high",
      title: "Localized JPEG Error Level (ELA) Spike",
      detail: `Block spike ratio of ${elaResult.spikeRatio}x detected (max block ${elaResult.maxBlock} vs mean ${elaResult.globalMean}), indicating possible pasted or re-saved text/regions.`,
      points: pts
    });
  } else if (elaResult.spikeRatio >= 2.1) {
    const pts = 12;
    riskScore += pts;
    findings.push({
      severity: "medium",
      title: "Moderate Compression Variance in ELA",
      detail: `ELA spike ratio is ${elaResult.spikeRatio}x. Some sections differ slightly in compression level.`,
      points: pts
    });
  } else {
    findings.push({
      severity: "pass",
      title: "Uniform Error Level Distribution",
      detail: `ELA spike ratio (${elaResult.spikeRatio}x) shows consistent compression across the document.`,
      points: 0
    });
  }

  // 6. Edge / High-Pass Sharpness Discontinuity Check
  if (edgeResult.noiseAnomalyRatio >= 3.2) {
    const pts = 16;
    riskScore += pts;
    findings.push({
      severity: "medium",
      title: "Sharpness / Pixel Noise Discontinuity",
      detail: `High-pass edge ratio (${edgeResult.noiseAnomalyRatio}x) found an isolated region with abnormal pixel noise or artificial sharpening.`,
      points: pts
    });
  }

  // 7. File Metadata Editing Software Check
  if (softwareMatch !== "None Detected") {
    const pts = 25;
    riskScore += pts;
    findings.push({
      severity: "high",
      title: "Image/PDF Editing Software Signature Found",
      detail: `File metadata header contains "${softwareMatch}", indicating the file was saved or modified with an editing tool.`,
      points: pts
    });
  } else {
    findings.push({
      severity: "pass",
      title: "No Editing Software Signature in Header",
      detail: "No known image manipulation tool tags were found in the inspected file bytes.",
      points: 0
    });
  }

  // 8. Resolution Sanity Check
  if (canvasWidth < 360 || canvasHeight < 220) {
    const pts = 10;
    riskScore += pts;
    findings.push({
      severity: "medium",
      title: "Low Image Resolution",
      detail: `Dimensions (${canvasWidth} × ${canvasHeight} px) are very small, limiting forensic reliability.`,
      points: pts
    });
  }

  // Final Score & Verdict
  riskScore = Math.min(100, Math.max(0, riskScore));

  let status = "LIKELY GENUINE";
  let statusDescription = "No significant suspicious indicators found during automated screening.";
  if (riskScore >= 60) {
    status = "POSSIBLY TAMPERED";
    statusDescription = "Multiple suspicious indicators were found across text rules, alignment, or pixel forensics.";
  } else if (riskScore >= 30) {
    status = "SUSPICIOUS";
    statusDescription = "Some unusual indicators were found. Manual human review is recommended.";
  }

  return {
    resolvedTypeLabel: profile.label,
    idDetected: idMatch ? idMatch[0] : "Not Found",
    dateDetected: (text.match(/\b\d{2}[\/.-]\d{2}[\/.-]\d{4}\b/) || ["Not Found"])[0],
    matchedKeywords,
    riskScore,
    status,
    statusDescription,
    findings
  };
}

/**
 * Checks Tesseract line bounding boxes for abnormal font-size jumps or vertical jitter.
 */
function analyzeFontAndAlignment(lines) {
  const bodyLines = (lines || []).filter((line) => (line.words || []).length >= 2);
  if (bodyLines.length < 3) {
    return { isSuspicious: false, reason: "" };
  }

  const heights = bodyLines.map((line) => Math.max(1, line.bbox.y1 - line.bbox.y0));
  const sortedHeights = [...heights].sort((a, b) => a - b);
  const medianHeight = sortedHeights[Math.floor(sortedHeights.length / 2)];

  // Skip first line (often title header) and inspect remaining body lines
  for (let i = 1; i < bodyLines.length; i++) {
    const h = heights[i];
    const ratio = h / medianHeight;
    if (ratio > 1.75 || ratio < 0.52) {
      return {
        isSuspicious: true,
        reason: `Line "${bodyLines[i].text.trim().slice(0, 32)}" has an irregular font height (${Math.round(h)}px vs ${Math.round(medianHeight)}px median).`
      };
    }

    // Check vertical baseline jitter inside a single line
    const words = bodyLines[i].words;
    const wordTops = words.map((w) => w.bbox.y0);
    const maxSpread = Math.max(...wordTops) - Math.min(...wordTops);
    if (maxSpread > medianHeight * 0.65) {
      return {
        isSuspicious: true,
        reason: `Uneven vertical baseline shift (${Math.round(maxSpread)}px) detected inside line "${bodyLines[i].text.trim().slice(0, 28)}".`
      };
    }
  }

  return { isSuspicious: false, reason: "" };
}

/* --------------------------------------------------------------------------
   9. RENDERING RESULTS & REPORT EXPORT
   -------------------------------------------------------------------------- */
function renderVerificationReport(evaluation, ocrData, elaResult, edgeResult, softwareMatch) {
  resultEmptyState.hidden = true;
  resultContent.hidden = false;

  // Status Banner Styling & Icon
  statusBanner.classList.remove("status-genuine", "status-suspicious", "status-tampered");
  if (evaluation.status === "LIKELY GENUINE") {
    statusBanner.classList.add("status-genuine");
    statusIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
    riskGaugeFill.style.stroke = "#15803d";
  } else if (evaluation.status === "SUSPICIOUS") {
    statusBanner.classList.add("status-suspicious");
    statusIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
    riskGaugeFill.style.stroke = "#b45309";
  } else {
    statusBanner.classList.add("status-tampered");
    statusIcon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`;
    riskGaugeFill.style.stroke = "#b91c1c";
  }

  statusBadgeText.textContent = evaluation.status;
  statusDescription.textContent = evaluation.statusDescription;

  // Risk Score Gauge (Circumference = 2 * PI * 42 = ~264)
  riskScoreValue.textContent = evaluation.riskScore;
  const offset = 264 - (evaluation.riskScore / 100) * 264;
  riskGaugeFill.style.strokeDashoffset = offset;
  riskScoreLabel.textContent = evaluation.riskScore >= 60 ? "High Risk" : evaluation.riskScore >= 30 ? "Medium Risk" : "Low Risk";

  // Telemetry Strip
  detectedTypeValue.textContent = evaluation.resolvedTypeLabel;
  ocrConfidenceValue.textContent = `${ocrData.confidence}%`;
  elaVarianceValue.textContent = `${elaResult.spikeRatio}x`;
  fileSoftwareValue.textContent = softwareMatch;

  // Findings List
  findingsList.innerHTML = "";
  evaluation.findings.forEach((item) => {
    const li = document.createElement("li");
    li.className = "finding-item";

    const badgeLabel = item.severity === "high" ? "ALERT" : item.severity === "medium" ? "WARN" : "PASS";
    const markerClass = item.severity === "high" ? "marker-high" : item.severity === "medium" ? "marker-medium" : "marker-pass";
    const ptsText = item.points > 0 ? `+${item.points} risk` : "0 risk";

    li.innerHTML = `
      <div class="finding-main">
        <span class="finding-marker ${markerClass}">${badgeLabel}</span>
        <div>
          <strong class="finding-title"></strong>
          <span class="finding-detail"></span>
        </div>
      </div>
      <span class="finding-pts tabular-nums">${ptsText}</span>
    `;
    li.querySelector(".finding-title").textContent = item.title;
    li.querySelector(".finding-detail").textContent = item.detail;
    findingsList.appendChild(li);
  });

  // Extracted Fields Grid
  extractedFieldsGrid.innerHTML = "";
  const fields = [
    { label: "Detected Document Type", value: evaluation.resolvedTypeLabel },
    { label: "Primary ID / Number", value: evaluation.idDetected },
    { label: "Date Pattern Found", value: evaluation.dateDetected },
    { label: "Matched Authority Cues", value: evaluation.matchedKeywords.slice(0, 4).join(", ") || "None" }
  ];
  fields.forEach((f) => {
    const box = document.createElement("div");
    box.className = "field-box";
    box.innerHTML = `<span class="field-box-label"></span><span class="field-box-value"></span>`;
    box.querySelector(".field-box-label").textContent = f.label;
    box.querySelector(".field-box-value").textContent = f.value;
    extractedFieldsGrid.appendChild(box);
  });

  ocrRawText.textContent = ocrData.text || "(No text could be extracted by OCR)";
  elaMetricsSummary.textContent = `Global Mean ELA: ${elaResult.globalMean} · Max Block ELA: ${elaResult.maxBlock} · Spike Ratio: ${elaResult.spikeRatio}x`;
  edgeMetricsSummary.textContent = `Median Block Edge Energy: ${edgeResult.medianNoise} · Max Block Energy: ${edgeResult.maxNoise} · Discontinuity Ratio: ${edgeResult.noiseAnomalyRatio}x`;

  currentReport = {
    fileName: currentFile.name,
    analyzedAt: new Date().toISOString(),
    ...evaluation,
    ocrConfidence: ocrData.confidence,
    elaResult,
    edgeResult,
    softwareMatch,
    rawText: ocrData.text
  };

  downloadReportBtn.disabled = false;
  printReportBtn.disabled = false;
}

function switchInspectionTab(tabName) {
  document.querySelectorAll(".inspect-tab").forEach((btn) => {
    const active = btn.dataset.tab === tabName;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", active ? "true" : "false");
  });

  document.getElementById("tabPanelOcr").hidden = tabName !== "ocr";
  document.getElementById("tabPanelEla").hidden = tabName !== "ela";
  document.getElementById("tabPanelEdge").hidden = tabName !== "edge";
}

function downloadTextReport() {
  if (!currentReport) return;

  const lines = [
    "================================================================",
    "DOCUVERIFY — DOCUMENT VERIFICATION & FORENSIC SCREENING REPORT",
    "================================================================",
    `File Name        : ${currentReport.fileName}`,
    `Analyzed At      : ${currentReport.analyzedAt}`,
    `Document Type    : ${currentReport.resolvedTypeLabel}`,
    `Verification     : ${currentReport.status}`,
    `Risk Score       : ${currentReport.riskScore} / 100`,
    `OCR Confidence   : ${currentReport.ocrConfidence}%`,
    `ELA Spike Ratio  : ${currentReport.elaResult.spikeRatio}x`,
    `Editor Metadata  : ${currentReport.softwareMatch}`,
    "",
    "--- SUSPICIOUS INDICATORS & CHECKS ---",
    ...currentReport.findings.map((f) => `[${f.severity.toUpperCase()}] ${f.title} (+${f.points}): ${f.detail}`),
    "",
    "--- EXTRACTED OCR TEXT ---",
    currentReport.rawText || "(No text extracted)",
    "",
    "DISCLAIMER: Automated academic prototype screening result only. Not official proof of authenticity."
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `DocuVerify_Report_${currentReport.fileName.replace(/\.[^.]+$/, "")}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

/* --------------------------------------------------------------------------
   10. SESSION DASHBOARD STATISTICS (sessionStorage)
   -------------------------------------------------------------------------- */
function getSessionHistory() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveAnalysisToSession(entry) {
  const history = getSessionHistory();
  history.unshift(entry);
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, 25)));
  renderDashboardStats();
}

function renderDashboardStats() {
  const history = getSessionHistory();
  const total = history.length;
  const genuine = history.filter((h) => h.status === "LIKELY GENUINE").length;
  const suspicious = history.filter((h) => h.status === "SUSPICIOUS").length;
  const tampered = history.filter((h) => h.status === "POSSIBLY TAMPERED").length;

  // Update Hero KPI strip & Dashboard Stat Cards
  document.getElementById("heroStatTotal").textContent = total;
  document.getElementById("heroStatGenuine").textContent = genuine;
  document.getElementById("heroStatSuspicious").textContent = suspicious;
  document.getElementById("heroStatTampered").textContent = tampered;

  document.getElementById("dashStatTotal").textContent = total;
  document.getElementById("dashStatGenuine").textContent = genuine;
  document.getElementById("dashStatSuspicious").textContent = suspicious;
  document.getElementById("dashStatTampered").textContent = tampered;

  // Update Distribution Bars
  const pct = (n) => (total === 0 ? 0 : Math.round((n / total) * 100));
  const gPct = pct(genuine);
  const sPct = pct(suspicious);
  const tPct = pct(tampered);

  document.getElementById("barGenuine").style.width = `${gPct}%`;
  document.getElementById("barSuspicious").style.width = `${sPct}%`;
  document.getElementById("barTampered").style.width = `${tPct}%`;
  document.getElementById("barGenuinePct").textContent = `${gPct}%`;
  document.getElementById("barSuspiciousPct").textContent = `${sPct}%`;
  document.getElementById("barTamperedPct").textContent = `${tPct}%`;

  // Update History Table
  const tbody = document.getElementById("historyTableBody");
  tbody.innerHTML = "";

  if (total === 0) {
    tbody.innerHTML = `
      <tr id="historyEmptyRow">
        <td colspan="5" class="empty-table-cell">
          No documents analyzed in this session yet. Run an analysis above to populate logs.
        </td>
      </tr>
    `;
    return;
  }

  history.forEach((item) => {
    const tr = document.createElement("tr");
    const statusClass =
      item.status === "LIKELY GENUINE"
        ? "text-genuine"
        : item.status === "SUSPICIOUS"
          ? "text-suspicious"
          : "text-tampered";

    tr.innerHTML = `
      <td></td>
      <td></td>
      <td class="num-col">${item.riskScore} / 100</td>
      <td><span class="table-status-text ${statusClass}">${item.status}</span></td>
      <td class="num-col">${item.timestamp}</td>
    `;
    tr.children[0].textContent = item.fileName;
    tr.children[1].textContent = item.docType;
    tbody.appendChild(tr);
  });
}

/* --------------------------------------------------------------------------
   11. HELPER UTILITIES & CONTACT FORM HANDLER
   -------------------------------------------------------------------------- */
function updateProgress(message, percent) {
  progressStatusText.textContent = message;
  progressPercentText.textContent = `${percent}%`;
  progressBarFill.style.width = `${percent}%`;
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function clampByte(val) {
  return val < 0 ? 0 : val > 255 ? 255 : val;
}

function showTemporaryMessage(msg, type) {
  previewEmpty.hidden = false;
  previewEmpty.innerHTML = `<p style="color:${type === "error" ? "#b91c1c" : "#15803d"};font-weight:600;"></p>`;
  previewEmpty.querySelector("p").textContent = msg;
}

function handleContactSubmit(e) {
  e.preventDefault();
  const name = document.getElementById("contactName").value.trim();
  const email = document.getElementById("contactEmail").value.trim();
  const subject = document.getElementById("contactSubject").value.trim();
  const message = document.getElementById("contactMessage").value.trim();

  contactFeedback.hidden = false;
  contactFeedback.classList.remove("success", "error");

  if (!name || !email || !email.includes("@") || !subject || !message) {
    contactFeedback.classList.add("error");
    contactFeedback.textContent = "Please fill in your name, a valid email address, subject, and message.";
    return;
  }

  contactFeedback.classList.add("success");
  contactFeedback.textContent = `Thank you, ${name}! Your project inquiry has been recorded locally for this session.`;
  contactForm.reset();
}
