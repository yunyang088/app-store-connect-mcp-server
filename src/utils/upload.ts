import axios from 'axios';
import { createHash } from 'crypto';
import { open, stat } from 'fs/promises';
import type { UploadOperation } from '../types/index.js';
import { isAppleHost } from './urls.js';

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A single chunk PUT/POST can legitimately take minutes on a slow uplink;
// the timeout only guards against a hung connection never completing.
const UPLOAD_TIMEOUT_MS = 300_000;

export function isPngOrJpeg(buf: Buffer): boolean {
  return (buf.length >= 8 && buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a) ||
    (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff);
}

/**
 * Validate reservation upload operations before sending any bytes.
 * A reservation without operations must never be committed as uploaded,
 * and an operation pointing outside the local file would silently
 * truncate the upload and only fail later as an opaque checksum
 * mismatch at Apple.
 */
function validateUploadOperations(operations: UploadOperation[], totalSize: number): void {
  if (!Array.isArray(operations) || operations.length === 0) {
    throw new Error('Upload was reserved without upload operations; refusing to commit bytes that were never sent');
  }
  for (const [index, op] of operations.entries()) {
    const method = typeof op.method === 'string' ? op.method.toUpperCase() : '';
    if (method !== 'PUT' && method !== 'POST') {
      throw new Error(`Upload operation ${index} has an unexpected method: ${String(op.method)}`);
    }
    let url: URL;
    try {
      url = new URL(op.url);
    } catch {
      throw new Error(`Upload operation ${index} has an invalid URL`);
    }
    if (url.protocol !== 'https:') {
      throw new Error(`Upload operation ${index} URL must use https`);
    }
    if (!isAppleHost(url.hostname)) {
      throw new Error(`Upload operation ${index} URL host (${url.hostname}) is not an Apple host; update the allowed host suffixes in utils/urls.ts if Apple changed its upload CDN`);
    }
    if (!Number.isInteger(op.offset) || op.offset < 0 ||
        !Number.isInteger(op.length) || op.length < 1 ||
        op.offset + op.length > totalSize) {
      throw new Error(
        `Upload operation ${index} range ${op.offset}+${op.length} is outside the ${totalSize}-byte file`
      );
    }
  }
}

function operationHeaders(op: UploadOperation): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const h of op.requestHeaders ?? []) {
    headers[h.name] = h.value;
  }
  return headers;
}

// 按预留接口返回的 uploadOperations 把文件分片上传（截图、素材库、内购审核截图共用）
export async function uploadChunks(operations: UploadOperation[], buf: Buffer): Promise<void> {
  validateUploadOperations(operations, buf.length);
  for (const op of operations) {
    await axios.request({
      method: op.method,
      url: op.url,
      headers: operationHeaders(op),
      data: buf.subarray(op.offset, op.offset + op.length),
      timeout: UPLOAD_TIMEOUT_MS,
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    });
  }
}

/** Upload file parts without loading the full file into memory. */
export async function uploadFileChunks(operations: UploadOperation[], filePath: string): Promise<void> {
  const { size } = await stat(filePath);
  validateUploadOperations(operations, size);
  const file = await open(filePath, 'r');
  try {
    for (const op of operations) {
      const chunk = Buffer.alloc(op.length);
      let read = 0;
      while (read < op.length) {
        const result = await file.read(chunk, read, op.length - read, op.offset + read);
        if (result.bytesRead === 0) {
          throw new Error(`Unexpected end of file while uploading ${filePath}`);
        }
        read += result.bytesRead;
      }

      await axios.request({
        method: op.method,
        url: op.url,
        headers: operationHeaders(op),
        data: chunk,
        timeout: UPLOAD_TIMEOUT_MS,
        maxBodyLength: Infinity,
        maxContentLength: Infinity
      });
    }
  } finally {
    await file.close();
  }
}

export async function md5File(filePath: string): Promise<string> {
  const file = await open(filePath, 'r');
  const hash = createHash('md5');
  const buffer = Buffer.alloc(1024 * 1024);
  try {
    let position = 0;
    while (true) {
      const result = await file.read(buffer, 0, buffer.length, position);
      if (result.bytesRead === 0) break;
      hash.update(buffer.subarray(0, result.bytesRead));
      position += result.bytesRead;
    }
  } finally {
    await file.close();
  }
  return hash.digest('hex');
}
