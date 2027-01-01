// Copyright (C) 2026 DirectBrew contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import {FileSystem} from '@ps5-react/core';
import {LIMITS} from './constants.js';

const SECRET_PATTERNS = [
  /(authorization|x-api-key|api[_-]?key|token|password|pin|cookie|set-cookie|secret)([=:\s]+)[^\s&;,"']+/gi,
  /([?&](?:token|key|api_key|apikey|sig|signature|auth|password|pass)=)[^&\s]+/gi,
];

export function redactText(input) {
  let out = String(input ?? '');
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, (match, prefix, sep) => {
      if (typeof sep === 'string' && !match.startsWith('?') && !match.startsWith('&')) {
        return `${prefix}${sep}[REDACTED]`;
      }
      return `${prefix}[REDACTED]`;
    });
  }
  return out;
}

export function formatUtcTime(ms = Date.now()) {
  const sec = Math.max(0, Math.floor(Number(ms) / 1000) || 0);
  const pad = n => (n < 10 ? `0${n}` : `${n}`);
  const h = Math.floor(sec / 3600) % 24;
  const m = Math.floor(sec / 60) % 60;
  const s = sec % 60;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function createLogger({filePath = '', maxLines = LIMITS.maxLogLines} = {}) {
  const entries = [];
  const listeners = new Set();

  function log(level, scope, message) {
    const now = formatUtcTime(Date.now());
    const clean = redactText(message).slice(0, 400);
    const entry = {time: now, level, scope, message: clean};
    entries.push(entry);
    if (entries.length > maxLines) entries.shift();
    if (filePath) {
      try {
        const dir = filePath.slice(0, filePath.lastIndexOf('/'));
        if (dir && !FileSystem.exists(dir)) FileSystem.mkdir(dir, {recursive: true});
        FileSystem.appendFile(filePath, `[${now}] [${level}] [${scope}] ${clean}\n`);
      } catch {
        // Logging must never crash app workflows.
      }
    }
    for (const listener of listeners) {
      try { listener(entry); } catch {}
    }
    return entry;
  }

  return {
    info: (scope, message) => log('INFO', scope, message),
    warn: (scope, message) => log('WARN', scope, message),
    error: (scope, message) => log('ERROR', scope, message),
    entries: () => entries.slice().reverse(),
    clear() {
      entries.length = 0;
      if (filePath) {
        try { FileSystem.writeFile(filePath, ''); } catch {}
      }
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
