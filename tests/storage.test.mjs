import test from 'node:test';
import assert from 'node:assert/strict';
import {mockState} from './mock-core.mjs';
import {
  checkFreeSpace,
  classifyInstallMode,
  detectFormat,
  formatBytes,
  formatEta,
  pickBestDrive,
  planArtifactStorage,
  sanitizeFilename,
  scanInstalledItems,
  scanOrphans,
} from '../services/storage.js';

test('detectFormat recognizes compound and single extensions', () => {
  assert.equal(detectFormat('app.exfat'), 'exfat');
  assert.equal(detectFormat('app.ffpfsc'), 'ffpfsc');
  assert.equal(detectFormat('pkg.tar.gz'), 'tar.gz');
  assert.equal(detectFormat('bundle.tgz'), 'tar.gz');
  assert.equal(detectFormat('tool.elf'), 'elf');
  assert.equal(detectFormat('unknown.bin', 'ffpkg'), 'bin');
  assert.equal(detectFormat('noext', 'fpkg'), 'fpkg');
});

test('planArtifactStorage routes images directly to homebrew/ with 1x footprint', () => {
  const size = 2 * 1024 ** 3;
  const plan = planArtifactStorage({
    filename: 'MyApp.exfat',
    format: 'exfat',
    sizeBytes: size,
    storageRoot: '/data',
    settings: {singleStorageMode: true},
  });
  assert.equal(plan.mode, 'direct-mount');
  assert.equal(plan.badge, '1× DIRECT');
  assert.equal(plan.destination, '/data/homebrew/MyApp.exfat');
  assert.equal(plan.peakBytes, size);
  assert.equal(plan.finalBytes, size);
  assert.equal(plan.autoClean, false);
});

test('planArtifactStorage uses stream-clean staging and auto-delete for archives', () => {
  const size = 100 * 1024 ** 2;
  const plan = planArtifactStorage({
    filename: 'Release.zip',
    format: 'zip',
    sizeBytes: size,
    storageRoot: '/mnt/usb0',
    settings: {singleStorageMode: true, autoDeleteArchiveAfterExtract: true},
  });
  assert.equal(plan.mode, 'stream-clean');
  assert.equal(plan.destination, '/mnt/usb0/downloads/archives/Release.zip');
  assert.equal(plan.stagingDir, '/mnt/usb0/homebrew/.Release.installing');
  assert.equal(plan.extractTargetDir, '/mnt/usb0/homebrew/Release');
  assert.equal(plan.autoClean, true);
  assert.ok(plan.peakBytes > size);
  assert.ok(plan.finalBytes < plan.peakBytes);
});

test('planArtifactStorage marks PKG install-clean with honest peak warning', () => {
  const size = 500 * 1024 ** 2;
  const plan = planArtifactStorage({
    filename: 'Homebrew.pkg',
    format: 'pkg',
    sizeBytes: size,
    storageRoot: '/data',
    settings: {singleStorageMode: true, autoDeletePkgAfterInstall: true},
  });
  assert.equal(plan.mode, 'install-clean');
  assert.equal(plan.peakBytes, size * 2);
  assert.equal(plan.finalBytes, size);
  assert.match(plan.warning, /2×/);
});

test('checkFreeSpace and pickBestDrive catch insufficient storage', () => {
  const plan = planArtifactStorage({filename: 'Big.exfat', sizeBytes: 5 * 1024 ** 3, storageRoot: '/download0'});
  const tight = checkFreeSpace(plan, 2 * 1024 ** 3);
  assert.equal(tight.hasSpace, false);
  assert.ok(tight.deficitBytes > 3 * 1024 ** 3);

  const drives = [
    {path: '/download0', free: 1 * 1024 ** 3},
    {path: '/mnt/usb0', free: 80 * 1024 ** 3},
  ];
  assert.equal(pickBestDrive(drives, 5 * 1024 ** 3).path, '/mnt/usb0');
});

test('sanitizeFilename strips traversal and illegal chars', () => {
  assert.equal(sanitizeFilename('../../evil:file?.exfat'), 'evil_file_.exfat');
  assert.equal(sanitizeFilename('..'), 'artifact.bin');
});

test('scanInstalledItems and scanOrphans separate valid apps from leftover temps', () => {
  mockState.reset();
  mockState.files.set('/data/homebrew/Good.exfat', 'data');
  mockState.files.set('/data/homebrew/Half.exfat.part', 'partial');
  mockState.dirs.add('/data/homebrew/.Old.installing');
  mockState.dirs.add('/data/homebrew/backports');
  mockState.files.set('/data/GothStore/payloads/tool.elf', 'elf');

  const installed = scanInstalledItems(['/data']);
  assert.deepEqual(installed.map(i => i.name).sort(), ['Good.exfat', 'tool.elf']);

  const orphans = scanOrphans(['/data']);
  assert.equal(orphans.length, 2);
  assert.ok(orphans.some(o => o.name === 'Half.exfat.part'));
  assert.ok(orphans.some(o => o.name === '.Old.installing'));
});

test('formatting helpers return readable units', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1536), '1.5 KiB');
  assert.equal(formatEta(1024 * 1024 * 10, 1024 * 1024), '10s');
  assert.equal(classifyInstallMode('ffpfsc').badge, '1× DIRECT');
});
