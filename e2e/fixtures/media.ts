export interface UploadFilePayload {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

const VALID_PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';

const VALID_JPEG_1X1_BASE64 =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+ZP3E//Z';

/**
 * Returns a verified, decodable 69-byte 1x1 RGB PNG image buffer.
 */
export function createValidPngBuffer(): Buffer {
  return Buffer.from(VALID_PNG_1X1_BASE64, 'base64');
}

/**
 * Returns a verified, decodable 633-byte 1x1 RGB JPEG image buffer.
 */
export function createValidJpegBuffer(): Buffer {
  return Buffer.from(VALID_JPEG_1X1_BASE64, 'base64');
}

export function createValidPngPayload(filename = 'sample.png'): UploadFilePayload {
  return {
    name: filename,
    mimeType: 'image/png',
    buffer: createValidPngBuffer(),
  };
}

export function createValidJpegPayload(filename = 'sample.jpg'): UploadFilePayload {
  return {
    name: filename,
    mimeType: 'image/jpeg',
    buffer: createValidJpegBuffer(),
  };
}

export function createCorruptTextBuffer(): Buffer {
  return Buffer.from('Plain text payload — not a valid image\n', 'utf8');
}

export function createInvalidTxtPayload(filename = 'notes.txt'): UploadFilePayload {
  return {
    name: filename,
    mimeType: 'text/plain',
    buffer: createCorruptTextBuffer(),
  };
}

export function createInvalidSvgBuffer(): Buffer {
  return Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    'utf8',
  );
}

export function createInvalidSvgPayload(filename = 'xss.svg'): UploadFilePayload {
  return {
    name: filename,
    mimeType: 'image/svg+xml',
    buffer: createInvalidSvgBuffer(),
  };
}

export function createCorruptImagePayload(filename = 'corrupt.png'): UploadFilePayload {
  return {
    name: filename,
    mimeType: 'image/png',
    buffer: Buffer.from('NOT_A_VALID_PNG_PAYLOAD_CORRUPT_MAGIC_BYTES', 'utf8'),
  };
}

/**
 * Starts with valid PNG magic bytes (`89 50 4E 47 0D 0A 1A 0A`) and pads past 10 MB
 * so magic-byte checks pass and size-limit rejection (`413`/`400`) is isolated cleanly.
 */
export function createOversizedBuffer(bytes = 10 * 1024 * 1024 + 1024): Buffer {
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const targetSize = Math.max(bytes, pngHeader.length);
  const buffer = Buffer.alloc(targetSize, 0x41);
  pngHeader.copy(buffer, 0);
  return buffer;
}

export function createOversizedPayload(
  filename = 'oversized.png',
  bytes = 10 * 1024 * 1024 + 1024,
): UploadFilePayload {
  return {
    name: filename,
    mimeType: 'image/png',
    buffer: createOversizedBuffer(bytes),
  };
}
