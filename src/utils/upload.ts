import axios from 'axios';
import { createHash } from 'crypto';
import { open } from 'fs/promises';
import type { UploadOperation } from '../types/index.js';

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 按预留接口返回的 uploadOperations 把文件分片上传（截图、素材库、内购审核截图共用）
export async function uploadChunks(operations: UploadOperation[], buf: Buffer): Promise<void> {
  for (const op of operations) {
    const headers: Record<string, string> = {};
    for (const h of op.requestHeaders ?? []) {
      headers[h.name] = h.value;
    }
    await axios.request({
      method: op.method,
      url: op.url,
      headers,
      data: buf.subarray(op.offset, op.offset + op.length),
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    });
  }
}

/** Upload file parts without loading the full file into memory. */
export async function uploadFileChunks(operations: UploadOperation[], filePath: string): Promise<void> {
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

      const headers: Record<string, string> = {};
      for (const h of op.requestHeaders ?? []) {
        headers[h.name] = h.value;
      }
      await axios.request({
        method: op.method,
        url: op.url,
        headers,
        data: chunk,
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
