/**
 * Model loader utility for downloading and caching ONNX models.
 *
 * Downloads personality classifier models from HuggingFace Hub and
 * caches them locally for efficient reuse.
 */

import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';

// Default cache directory
const DEFAULT_CACHE_DIR = process.env.MODEL_CACHE_DIR || './.cache/models';

// Metadata file for tracking downloaded models
const METADATA_FILE = 'model-metadata.json';

interface ModelMetadata {
  url: string;
  localPath: string;
  downloadedAt: string;
  etag?: string;
  size?: number;
}

interface MetadataStore {
  [url: string]: ModelMetadata;
}

/**
 * Get the cache directory path.
 */
function getCacheDir(): string {
  const cacheDir = process.env.MODEL_CACHE_DIR || DEFAULT_CACHE_DIR;
  if (!existsSync(cacheDir)) {
    mkdirSync(cacheDir, { recursive: true });
  }
  return cacheDir;
}

/**
 * Load metadata store from disk.
 */
function loadMetadata(): MetadataStore {
  const metadataPath = join(getCacheDir(), METADATA_FILE);
  if (!existsSync(metadataPath)) {
    return {};
  }
  try {
    return JSON.parse(readFileSync(metadataPath, 'utf-8'));
  } catch {
    return {};
  }
}

/**
 * Save metadata store to disk.
 */
function saveMetadata(metadata: MetadataStore): void {
  const metadataPath = join(getCacheDir(), METADATA_FILE);
  writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
}

/**
 * Generate a cache key from a URL.
 */
function urlToFilename(url: string): string {
  const hash = createHash('md5').update(url).digest('hex');
  return `model-${hash}.onnx`;
}

/**
 * Download a model from a URL and cache it locally.
 *
 * @param url - URL to download the model from
 * @param forceRefresh - If true, redownload even if cached
 * @returns Path to the local model file
 */
export async function downloadModel(
  url: string,
  forceRefresh = false
): Promise<string> {
  const cacheDir = getCacheDir();
  const filename = urlToFilename(url);
  const localPath = join(cacheDir, filename);

  // Check if we already have this model cached
  if (!forceRefresh && existsSync(localPath)) {
    const metadata = loadMetadata();
    if (metadata[url]) {
      console.log(`[ModelLoader] Using cached model: ${localPath}`);
      return localPath;
    }
  }

  // Download the model
  console.log(`[ModelLoader] Downloading model from ${url}`);

  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Lindr-API/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(
      `Failed to download model: ${response.status} ${response.statusText}`
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  writeFileSync(localPath, Buffer.from(arrayBuffer));

  // Update metadata
  const metadata = loadMetadata();
  metadata[url] = {
    url,
    localPath,
    downloadedAt: new Date().toISOString(),
    etag: response.headers.get('etag') || undefined,
    size: arrayBuffer.byteLength,
  };
  saveMetadata(metadata);

  console.log(
    `[ModelLoader] Model saved to ${localPath} (${(arrayBuffer.byteLength / 1024).toFixed(1)} KB)`
  );

  return localPath;
}

/**
 * Check if a model is cached locally.
 *
 * @param url - URL of the model to check
 * @returns True if the model is cached
 */
export function isModelCached(url: string): boolean {
  const filename = urlToFilename(url);
  const localPath = join(getCacheDir(), filename);
  return existsSync(localPath);
}

/**
 * Get the local path for a cached model.
 *
 * @param url - URL of the model
 * @returns Local path or null if not cached
 */
export function getCachedModelPath(url: string): string | null {
  const filename = urlToFilename(url);
  const localPath = join(getCacheDir(), filename);
  if (existsSync(localPath)) {
    return localPath;
  }
  return null;
}

/**
 * Clear all cached models.
 */
export function clearModelCache(): void {
  const cacheDir = getCacheDir();
  const metadata = loadMetadata();

  for (const entry of Object.values(metadata)) {
    const { localPath } = entry;
    if (existsSync(localPath)) {
      try {
        require('fs').unlinkSync(localPath);
      } catch {
        // Ignore errors
      }
    }
  }

  saveMetadata({});
  console.log('[ModelLoader] Cache cleared');
}

/**
 * Get information about cached models.
 */
export function getCacheInfo(): {
  cacheDir: string;
  modelCount: number;
  totalSize: number;
  models: Array<{
    url: string;
    localPath: string;
    downloadedAt: string;
    size?: number;
  }>;
} {
  const cacheDir = getCacheDir();
  const metadata = loadMetadata();
  const models = Object.values(metadata);

  return {
    cacheDir,
    modelCount: models.length,
    totalSize: models.reduce((sum, m) => sum + (m.size || 0), 0),
    models: models.map((m) => ({
      url: m.url,
      localPath: m.localPath,
      downloadedAt: m.downloadedAt,
      size: m.size,
    })),
  };
}
