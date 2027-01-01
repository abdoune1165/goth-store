// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {Archives, Controller, FileSystem, Notifications, Packages, Power} from '@ps5-react/core';
import {LED_COLORS, LIMITS} from './constants.js';
import {
  applySpeedLimit,
  computeBackoffMs,
  createHostHealthTracker,
  enqueueReliableDownload,
  extractOrigin,
  isFatalTransferError,
  probeDownloadUrl,
} from './connectivity.js';
import {checkFreeSpace, detectFormat, planArtifactStorage, sanitizeFilename} from './storage.js';

function makeJobId() {
  return `job_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/**
 * Coordinates resilient downloads, heap-safe serialized archive extraction
 * (never extracts while downloading on the 128 MiB floor), direct-mount routing,
 * PKG installation, and optional single-storage source cleanup.
 */
export function createPipeline({store, logger, getSettings, onChange}) {
  const hostHealth = createHostHealthTracker();
  hostHealth.loadSnapshot(store?.load('host-health.json', []));

  const savedJobs = store?.load('queue.json', []);
  let jobs = Array.isArray(savedJobs)
    ? savedJobs.map(j => (
        ['probing', 'downloading', 'extracting', 'installing', 'cleaning', 'waiting-retry'].includes(j.state)
          ? {...j, state: 'paused', detail: 'Paused after restart — press Resume to continue.'}
          : j
      ))
    : [];

  const activeTasks = new Map(); // jobId -> {task, unsub, phase}
  const retryTimers = new Map(); // jobId -> timerId
  let runningJobId = null;
  let extractingJobId = null;
  let installingJobId = null;
  let disposed = false;

  function persist() {
    store?.save('queue.json', jobs.slice(0, 60));
    store?.save('host-health.json', hostHealth.snapshot());
  }

  function updateLed() {
    const settings = getSettings();
    if (!settings?.ledEnabled) return;
    let color = LED_COLORS.idle;
    if (jobs.some(j => j.state === 'extracting')) color = LED_COLORS.extracting;
    else if (jobs.some(j => j.state === 'installing')) color = LED_COLORS.installing;
    else if (jobs.some(j => j.state === 'downloading' || j.state === 'probing')) color = LED_COLORS.downloading;
    else if (jobs.some(j => j.state === 'failed')) color = LED_COLORS.error;
    else if (jobs.some(j => j.state === 'paused' || j.state === 'waiting-retry')) color = LED_COLORS.paused;
    try { Controller.setLightBar(color); } catch {}
  }

  function updateKeepAwake() {
    const busy = jobs.some(j => ['probing', 'downloading', 'extracting', 'installing', 'cleaning', 'queued', 'waiting-retry'].includes(j.state));
    try { Power.keepAwake(busy); } catch {}
  }

  function emit() {
    persist();
    updateLed();
    updateKeepAwake();
    onChange?.(jobs.map(j => ({...j})));
  }

  function patchJob(id, patch) {
    const idx = jobs.findIndex(j => j.id === id);
    if (idx === -1) return null;
    jobs[idx] = {...jobs[idx], ...patch, updatedAt: Date.now()};
    return jobs[idx];
  }

  function clearRetryTimer(id) {
    const timer = retryTimers.get(id);
    if (timer != null) {
      clearTimeout(timer);
      retryTimers.delete(id);
    }
  }

  function pauseDownloadsForExtraction(ownerJobId) {
    const settings = getSettings();
    if (settings.pauseDownloadsDuringExtract === false) return;
    for (const [id, handle] of activeTasks.entries()) {
      if (id === ownerJobId || handle.phase !== 'downloading') continue;
      handle.unsub?.();
      try { handle.task.cancel(); } catch {}
      activeTasks.delete(id);
      patchJob(id, {state: 'queued', suspendedForExtract: true, speedBps: 0, detail: 'Waiting for archive extraction (memory guard).'});
      logger?.info('pipeline', `Paused download ${id} during extraction to protect heap budget.`);
    }
  }

  function ensureParentDirs(plan) {
    try {
      if (!FileSystem.exists(plan.destinationDir)) {
        FileSystem.mkdir(plan.destinationDir, {recursive: true});
      }
      if (plan.mode === 'stream-clean') {
        const hbDir = `${plan.storageRoot}/homebrew`;
        if (!FileSystem.exists(hbDir)) FileSystem.mkdir(hbDir, {recursive: true});
      }
    } catch (err) {
      throw new Error(`Could not create folder ${plan.destinationDir}: ${err?.message || err}`);
    }
  }

  async function finalizeCleanup(job) {
    const settings = getSettings();
    const shouldClean = job.mode === 'stream-clean'
      ? (settings.singleStorageMode !== false && settings.autoDeleteArchiveAfterExtract !== false)
      : job.mode === 'install-clean'
        ? (settings.singleStorageMode !== false && settings.autoDeletePkgAfterInstall !== false)
        : false;
    if (!shouldClean) return;
    patchJob(job.id, {state: 'cleaning', detail: 'Cleaning source file (single-storage mode)…'});
    emit();
    try {
      await FileSystem.removeAsync(job.destination, {background: true});
      logger?.info('storage', `Removed source after install to save space: ${job.destination}`);
    } catch (err) {
      logger?.warn('storage', `Could not auto-remove ${job.destination}: ${err?.message || err}`);
    }
  }

  async function runExtractStage(job) {
    if (extractingJobId && extractingJobId !== job.id) {
      patchJob(job.id, {state: 'queued', detail: 'Waiting for active extraction to finish…'});
      emit();
      return;
    }
    extractingJobId = job.id;
    pauseDownloadsForExtraction(job.id);
    patchJob(job.id, {state: 'extracting', speedBps: 0, detail: 'Inspecting archive headers…'});
    emit();

    try {
      const inspection = Archives.inspect([job.destination]);
      if (inspection?.refusal) {
        throw new Error(`Archive refused: ${inspection.refusal}`);
      }
      const target = job.stagingDir || `${job.storageRoot}/homebrew/.${job.id}.installing`;
      if (FileSystem.exists(target)) {
        try { await FileSystem.removeAsync(target); } catch {}
      }
      const task = Archives.extract({
        sources: [job.destination],
        destination: target,
        maxBytes: Math.max(LIMITS.archiveHeaderMaxBytes, (job.totalBytes || 0) * 8 || 100 * 1024 ** 3),
        password: job.archivePassword || undefined,
      });
      const unsub = task.subscribe(snap => {
        patchJob(job.id, {
          state: 'extracting',
          writtenBytes: snap.written || 0,
          detail: `Extracting ${snap.state || ''}…`,
        });
        onChange?.(jobs.map(j => ({...j})));
      });
      activeTasks.set(job.id, {task, unsub, phase: 'extracting'});
      await task.done;
      unsub();
      activeTasks.delete(job.id);

      // Promote hidden .installing folder atomically so ShadowMount+ never reads partial files.
      if (job.extractTargetDir && job.extractTargetDir !== target) {
        if (FileSystem.exists(job.extractTargetDir)) {
          await FileSystem.removeAsync(job.extractTargetDir);
        }
        FileSystem.rename(target, job.extractTargetDir);
      }

      await finalizeCleanup(job);
      patchJob(job.id, {
        state: 'completed',
        progress: 1,
        detail: job.autoClean ? 'Extracted & source deleted (1× final footprint).' : 'Extracted to homebrew/.',
      });
      try { Notifications.show('Goth Store', `${job.title} extracted and ready.`); } catch {}
      logger?.info('installer', `Extraction complete for ${job.title}`);
    } catch (err) {
      activeTasks.delete(job.id);
      if (err?.name === 'AbortError') {
        patchJob(job.id, {state: 'paused', detail: 'Extraction paused.'});
      } else {
        patchJob(job.id, {state: 'failed', error: err?.message || String(err), detail: 'Extraction failed.'});
        logger?.error('installer', `Extract failed for ${job.title}: ${err?.message || err}`);
      }
    } finally {
      extractingJobId = null;
      if (runningJobId === job.id) runningJobId = null;
      emit();
      pump();
    }
  }

  async function runPkgInstallStage(job) {
    if (installingJobId && installingJobId !== job.id) {
      patchJob(job.id, {state: 'queued', detail: 'Waiting for current PKG install to finish…'});
      emit();
      return;
    }
    installingJobId = job.id;
    patchJob(job.id, {state: 'installing', speedBps: 0, detail: 'Sending package to console installer (port 9021)…'});
    emit();

    try {
      const task = Packages.install({path: job.destination, name: job.title});
      const unsub = task.subscribe(snap => {
        const pct = snap.total > 0 ? Math.min(1, (snap.written || 0) / snap.total) : 0;
        patchJob(job.id, {
          state: 'installing',
          progress: pct,
          detail: `Console install: ${snap.status || 'transferring'}`,
        });
        onChange?.(jobs.map(j => ({...j})));
      });
      activeTasks.set(job.id, {task, unsub, phase: 'installing'});
      await task.done;
      unsub();
      activeTasks.delete(job.id);

      await finalizeCleanup(job);
      patchJob(job.id, {
        state: 'completed',
        progress: 1,
        detail: job.autoClean ? 'Installed & source .pkg cleaned.' : 'Installed via console service.',
      });
      try { Notifications.show('Goth Store', `${job.title} installed.`); } catch {}
      logger?.info('installer', `PKG install complete for ${job.title}`);
    } catch (err) {
      activeTasks.delete(job.id);
      if (err?.name === 'AbortError') {
        patchJob(job.id, {state: 'paused', detail: 'Install monitoring stopped.'});
      } else {
        patchJob(job.id, {state: 'failed', error: err?.message || String(err), detail: 'Console PKG install failed.'});
        logger?.error('installer', `PKG install failed for ${job.title}: ${err?.message || err}`);
      }
    } finally {
      installingJobId = null;
      if (runningJobId === job.id) runningJobId = null;
      emit();
      pump();
    }
  }

  async function runDownloadAndPostInstall(jobId) {
    const job = jobs.find(j => j.id === jobId);
    if (!job || disposed) {
      if (runningJobId === jobId) runningJobId = null;
      return;
    }
    if (extractingJobId && getSettings().pauseDownloadsDuringExtract !== false) {
      if (runningJobId === jobId) runningJobId = null;
      return;
    }

    const settings = getSettings();
    applySpeedLimit(settings.speedLimitMbps);

    // Pick best healthy candidate URL, avoiding the exact URL that just failed when mirrors exist.
    const rankedUrls = hostHealth.rankUrls(job.candidates || [job.url]);
    const currentUrl = (rankedUrls.length > 1 && job.lastFailedUrl)
      ? (rankedUrls.find(u => u !== job.lastFailedUrl) || rankedUrls[0])
      : (rankedUrls[0] || job.url);
    const origin = extractOrigin(currentUrl);
    const otherMirrors = rankedUrls.filter(u => u !== currentUrl).slice(0, LIMITS.maxSourceMirrors);

    patchJob(jobId, {
      state: 'probing',
      activeUrl: currentUrl,
      error: '',
      detail: `Probing ${extractOrigin(currentUrl)}…`,
    });
    emit();

    let probed = null;
    try {
      probed = await probeDownloadUrl(currentUrl, {timeoutMs: 12000});
      if (!probed.ok) {
        throw new Error(`HTTP ${probed.status} from ${origin}`);
      }
      if (probed.isHtml) {
        throw new Error(`Server returned HTML page instead of binary (${origin})`);
      }
    } catch (err) {
      const msg = err?.message || String(err);
      // If probe itself hits a hard 404/HTML error, handle retry/fallback right away.
      if (isFatalTransferError(msg)) {
        handleTransferError(jobId, origin, currentUrl, msg, 0);
        return;
      }
      // Some hosts block small Range probes; warn and continue to real download engine.
      logger?.warn('net', `Probe warning for ${job.title}: ${msg}`);
    }

    // Re-check free space if server revealed a real file size.
    const knownBytes = probed?.totalBytes || job.expectedBytes || job.totalBytes || 0;
    if (knownBytes > 0) {
      const plan = planArtifactStorage({
        filename: job.filename,
        format: job.format,
        sizeBytes: knownBytes,
        storageRoot: job.storageRoot,
        settings,
      });
      try {
        const usage = FileSystem.diskUsage(job.storageRoot);
        const space = checkFreeSpace(plan, usage.free);
        if (!space.hasSpace) {
          patchJob(jobId, {state: 'failed', error: space.note, detail: 'Insufficient disk space.'});
          logger?.error('storage', `Blocked ${job.title}: ${space.note}`);
          if (runningJobId === jobId) runningJobId = null;
          emit();
          pump();
          return;
        }
      } catch {
        // Proceed if diskUsage is unsupported on this virtual root.
      }
      patchJob(jobId, {totalBytes: knownBytes, peakBytes: plan.peakBytes});
    }

    try {
      ensureParentDirs(job);
    } catch (err) {
      patchJob(jobId, {state: 'failed', error: err.message, detail: 'Storage folder error.'});
      if (runningJobId === jobId) runningJobId = null;
      emit();
      pump();
      return;
    }

    patchJob(jobId, {
      state: 'downloading',
      detail: `Downloading (${job.badge})…`,
    });
    emit();

    let lastSpeed = 0;
    try {
      const task = enqueueReliableDownload({
        url: currentUrl,
        mirrors: otherMirrors,
        destination: job.destination,
        storageRoot: job.storageRoot,
        expectedBytes: job.expectedBytes > 0 ? job.expectedBytes : undefined,
        sha256: job.sha256 || undefined,
        settings,
      });
      const unsub = task.subscribe(snap => {
        if (snap.bytesPerSecond > 0) lastSpeed = snap.bytesPerSecond;
        const total = snap.total || knownBytes || job.totalBytes || 0;
        const written = snap.written || 0;
        patchJob(jobId, {
          state: 'downloading',
          writtenBytes: written,
          totalBytes: total,
          progress: total > 0 ? Math.min(1, written / total) : 0,
          speedBps: snap.bytesPerSecond || 0,
          connections: snap.connections || 0,
          nativeRetries: snap.retries || 0,
          detail: `${snap.connections || 1} conn • ${snap.state || 'downloading'}`,
        });
        onChange?.(jobs.map(j => ({...j})));
      });
      activeTasks.set(jobId, {task, unsub, phase: 'downloading'});
      await task.done;
      unsub();
      activeTasks.delete(jobId);

      hostHealth.recordSuccess(origin, lastSpeed);
      logger?.info('net', `Download finished: ${job.title} (${job.destination})`);

      const latest = jobs.find(j => j.id === jobId);
      if (!latest) {
        if (runningJobId === jobId) runningJobId = null;
        return;
      }

      if (latest.mode === 'stream-clean') {
        await runExtractStage(latest);
      } else if (latest.mode === 'install-clean') {
        await runPkgInstallStage(latest);
      } else {
        patchJob(jobId, {
          state: 'completed',
          progress: 1,
          speedBps: 0,
          detail: latest.mode === 'direct-mount'
            ? 'Ready in homebrew/ (1× direct mount, zero copy).'
            : latest.mode === 'direct-payload'
              ? 'Saved in GothStore/payloads/ (1× footprint).'
              : 'Downloaded cleanly.',
        });
        try { Notifications.show('Goth Store', `${latest.title} ready.`); } catch {}
        if (runningJobId === jobId) runningJobId = null;
        emit();
        pump();
      }
    } catch (err) {
      activeTasks.delete(jobId);
      if (err?.name === 'AbortError') {
        const latest = jobs.find(j => j.id === jobId);
        if (latest && !latest.suspendedForExtract) {
          patchJob(jobId, {state: 'paused', speedBps: 0, detail: 'Paused — progress checkpoint saved.'});
        }
        if (runningJobId === jobId) runningJobId = null;
        emit();
        return;
      }
      handleTransferError(jobId, origin, currentUrl, err?.message || String(err), probed?.retryAfterMs || 0);
    }
  }

  function handleTransferError(jobId, origin, failedUrl, message, retryAfterMs) {
    const job = jobs.find(j => j.id === jobId);
    if (runningJobId === jobId) runningJobId = null;
    if (!job || disposed) return;
    hostHealth.recordFailure(origin, message);
    const settings = getSettings();
    const maxRetries = Math.max(0, Number(settings.maxRetries ?? 4));
    const fatal = isFatalTransferError(message);
    const candidateCount = (job.candidates || [job.url]).length;
    const nextAttempt = (job.attempts || 0) + 1;

    // Try next source mirror immediately on failure if alternatives exist.
    const canSwitchMirror = candidateCount > 1 && nextAttempt < candidateCount + maxRetries;
    if ((!fatal && nextAttempt <= maxRetries) || canSwitchMirror) {
      const delay = computeBackoffMs(nextAttempt, {retryAfterMs, jitterSeed: nextAttempt});
      patchJob(jobId, {
        state: 'waiting-retry',
        attempts: nextAttempt,
        lastFailedUrl: failedUrl,
        speedBps: 0,
        error: message,
        detail: `Retry ${nextAttempt}/${maxRetries} in ${(delay / 1000).toFixed(1)}s${candidateCount > 1 ? ' (switching mirror)' : ''}…`,
      });
      logger?.warn('net', `Retrying ${job.title} after error: ${message}`);
      emit();
      clearRetryTimer(jobId);
      const timer = setTimeout(() => {
        retryTimers.delete(jobId);
        if (disposed) return;
        const curr = jobs.find(j => j.id === jobId);
        if (curr && curr.state === 'waiting-retry') {
          patchJob(jobId, {state: 'queued'});
          emit();
          pump();
        }
      }, delay);
      retryTimers.set(jobId, timer);
      return;
    }

    patchJob(jobId, {
      state: 'failed',
      attempts: nextAttempt,
      lastFailedUrl: failedUrl,
      speedBps: 0,
      error: message,
      detail: fatal ? 'Stopped (non-retryable error).' : 'Max retries reached.',
    });
    logger?.error('net', `Failed ${job.title}: ${message}`);
    emit();
    pump();
  }

  function pump() {
    if (disposed) return;
    if (runningJobId || extractingJobId || installingJobId) return;
    if (activeTasks.size >= 1) return; // Keep memory bounded on PS5 128 MiB floor.
    const next = jobs.find(j => j.state === 'queued');
    if (!next) return;
    runningJobId = next.id;
    patchJob(next.id, {suspendedForExtract: false});
    runDownloadAndPostInstall(next.id);
  }

  function enqueue({title, url, mirrors = [], filename, format, sizeBytes = 0, sha256 = '', storageRoot, archivePassword = ''}) {
    const settings = getSettings();
    const safeFile = sanitizeFilename(filename || url.split('/').pop()?.split('?')[0] || 'download.bin');
    const resolvedFormat = detectFormat(safeFile, format);
    const plan = planArtifactStorage({
      filename: safeFile,
      format: resolvedFormat,
      sizeBytes,
      storageRoot: storageRoot || settings.preferredRoot || FileSystem.dataDir,
      settings,
    });
    const candidates = [url, ...(mirrors || [])].filter(Boolean);
    const job = {
      id: makeJobId(),
      title: String(title || safeFile).slice(0, 140),
      url,
      activeUrl: url,
      candidates,
      candidateIndex: 0,
      filename: plan.filename,
      format: plan.format,
      mode: plan.mode,
      badge: plan.badge,
      storageRoot: plan.storageRoot,
      destinationDir: plan.destinationDir,
      destination: plan.destination,
      extractTargetDir: plan.extractTargetDir,
      stagingDir: plan.stagingDir,
      autoClean: plan.autoClean,
      sha256,
      archivePassword,
      expectedBytes: sizeBytes > 0 ? sizeBytes : 0,
      totalBytes: sizeBytes > 0 ? sizeBytes : 0,
      peakBytes: plan.peakBytes,
      writtenBytes: 0,
      progress: 0,
      speedBps: 0,
      connections: 0,
      attempts: 0,
      nativeRetries: 0,
      state: 'queued',
      detail: `Queued (${plan.badge})`,
      error: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    jobs = [job, ...jobs];
    logger?.info('queue', `Queued ${job.title} [${job.badge}] -> ${job.destination}`);
    emit();
    pump();
    return job;
  }

  function pause(id) {
    clearRetryTimer(id);
    const handle = activeTasks.get(id);
    if (handle) {
      handle.unsub?.();
      try { handle.task.cancel(); } catch {}
      activeTasks.delete(id);
    }
    if (runningJobId === id) runningJobId = null;
    patchJob(id, {state: 'paused', suspendedForExtract: false, speedBps: 0, detail: 'Paused by user.'});
    emit();
    pump();
  }

  function resume(id) {
    const job = jobs.find(j => j.id === id);
    if (!job) return;
    clearRetryTimer(id);
    patchJob(id, {state: 'queued', error: '', detail: 'Resuming…'});
    emit();
    pump();
  }

  function retry(id) {
    const job = jobs.find(j => j.id === id);
    if (!job) return;
    clearRetryTimer(id);
    patchJob(id, {state: 'queued', attempts: 0, error: '', detail: 'Retrying…'});
    emit();
    pump();
  }

  function remove(id, {deletePartial = false} = {}) {
    clearRetryTimer(id);
    const handle = activeTasks.get(id);
    if (handle) {
      handle.unsub?.();
      try { handle.task.cancel(); } catch {}
      activeTasks.delete(id);
    }
    if (runningJobId === id) runningJobId = null;
    const target = jobs.find(j => j.id === id);
    jobs = jobs.filter(j => j.id !== id);
    if (deletePartial && target?.destination) {
      FileSystem.removeAsync(`${target.destination}.part`, {background: true}).catch(() => {});
      FileSystem.removeAsync(`${target.destination}.resume`, {background: true}).catch(() => {});
    }
    emit();
    pump();
  }

  function pauseAll() {
    let count = 0;
    for (const job of jobs.slice()) {
      if (['queued', 'probing', 'downloading', 'extracting', 'waiting-retry'].includes(job.state)) {
        pause(job.id);
        count++;
      }
    }
    return count;
  }

  function resumeAll() {
    let count = 0;
    for (const job of jobs.slice()) {
      if (job.state === 'paused' || job.state === 'failed') {
        clearRetryTimer(job.id);
        patchJob(job.id, {state: 'queued', error: '', detail: 'Resuming…'});
        count++;
      }
    }
    if (count > 0) {
      emit();
      pump();
    }
    return count;
  }

  function clearCompleted() {
    jobs = jobs.filter(j => j.state !== 'completed');
    emit();
  }

  function dispose() {
    disposed = true;
    for (const timer of retryTimers.values()) clearTimeout(timer);
    retryTimers.clear();
    for (const handle of activeTasks.values()) {
      handle.unsub?.();
      try { handle.task.cancel(); } catch {}
    }
    activeTasks.clear();
    try { Power.keepAwake(false); } catch {}
  }

  return {
    getJobs: () => jobs.map(j => ({...j})),
    hostHealth,
    enqueue,
    pause,
    pauseAll,
    resume,
    resumeAll,
    retry,
    remove,
    clearCompleted,
    pump,
    dispose,
  };
}
