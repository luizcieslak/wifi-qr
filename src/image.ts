export const ACCEPTED_LOGO_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
export const MAX_LOGO_BYTES = 5 * 1024 * 1024;
export const MAX_LOGO_PIXELS = 4_194_304;
export const MAX_LOGO_SIDE = 4096;

interface ImageDimensions {
  width: number;
  height: number;
}

interface DecodedImage extends ImageDimensions {
  close(): void;
}

export type LogoDecoder = (file: File) => Promise<DecodedImage>;

export class LogoValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LogoValidationError";
  }
}

function readArrayBuffer(file: File, signal?: AbortSignal): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => reader.abort();
    const cleanup = () => signal?.removeEventListener("abort", abort);

    reader.addEventListener("load", () => {
      cleanup();
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
        return;
      }
      reject(new LogoValidationError("We couldn't read that image. Try another file."));
    });
    reader.addEventListener("error", () => {
      cleanup();
      reject(new LogoValidationError("We couldn't read that image. Try another file."));
    });
    reader.addEventListener("abort", () => {
      cleanup();
      reject(new DOMException("Image selection was cancelled.", "AbortError"));
    });

    if (signal?.aborted) {
      reject(new DOMException("Image selection was cancelled.", "AbortError"));
      return;
    }

    signal?.addEventListener("abort", abort, { once: true });
    reader.readAsArrayBuffer(file);
  });
}

export function readLogoDataUrl(file: File, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => reader.abort();
    const cleanup = () => signal?.removeEventListener("abort", abort);

    reader.addEventListener("load", () => {
      cleanup();
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }
      reject(new LogoValidationError("We couldn't read that image. Try another file."));
    });
    reader.addEventListener("error", () => {
      cleanup();
      reject(new LogoValidationError("We couldn't read that image. Try another file."));
    });
    reader.addEventListener("abort", () => {
      cleanup();
      reject(new DOMException("Image selection was cancelled.", "AbortError"));
    });

    if (signal?.aborted) {
      reject(new DOMException("Image selection was cancelled.", "AbortError"));
      return;
    }

    signal?.addEventListener("abort", abort, { once: true });
    reader.readAsDataURL(file);
  });
}

function readPngDimensions(bytes: Uint8Array): ImageDimensions | null {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 24 || !signature.every((byte, index) => bytes[index] === byte)) {
    return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const isHeader = bytes[12] === 73 && bytes[13] === 72 && bytes[14] === 68 && bytes[15] === 82;
  if (!isHeader) {
    return null;
  }

  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function readJpegDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 11 || bytes[0] !== 255 || bytes[1] !== 216) {
    return null;
  }

  const startOfFrameMarkers = new Set([
    192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207,
  ]);
  let offset = 2;

  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 255) {
      return null;
    }
    while (offset < bytes.length && bytes[offset] === 255) {
      offset += 1;
    }

    const marker = bytes[offset];
    offset += 1;
    if (marker === undefined || marker === 217 || marker === 218) {
      return null;
    }
    if (marker === 1 || (marker >= 208 && marker <= 216)) {
      continue;
    }
    if (offset + 1 >= bytes.length) {
      return null;
    }

    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1];
    if (segmentLength < 2 || offset + segmentLength > bytes.length) {
      return null;
    }
    if (startOfFrameMarkers.has(marker)) {
      if (segmentLength < 7) {
        return null;
      }
      return {
        height: (bytes[offset + 3] << 8) | bytes[offset + 4],
        width: (bytes[offset + 5] << 8) | bytes[offset + 6],
      };
    }

    offset += segmentLength;
  }

  return null;
}

function hasAscii(bytes: Uint8Array, offset: number, value: string): boolean {
  return [...value].every((character, index) => bytes[offset + index] === character.charCodeAt(0));
}

function readWebpDimensions(bytes: Uint8Array): ImageDimensions | null {
  if (bytes.length < 25 || !hasAscii(bytes, 0, "RIFF") || !hasAscii(bytes, 8, "WEBP")) {
    return null;
  }

  if (hasAscii(bytes, 12, "VP8X") && bytes.length >= 30) {
    return {
      width: 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16),
      height: 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16),
    };
  }

  if (hasAscii(bytes, 12, "VP8L") && bytes[20] === 47) {
    return {
      width: 1 + bytes[21] + ((bytes[22] & 63) << 8),
      height: 1 + (bytes[22] >> 6) + (bytes[23] << 2) + ((bytes[24] & 15) << 10),
    };
  }

  if (
    hasAscii(bytes, 12, "VP8 ") &&
    bytes.length >= 30 &&
    bytes[23] === 157 &&
    bytes[24] === 1 &&
    bytes[25] === 42
  ) {
    return {
      width: (bytes[26] | (bytes[27] << 8)) & 16_383,
      height: (bytes[28] | (bytes[29] << 8)) & 16_383,
    };
  }

  return null;
}

function readDimensions(buffer: ArrayBuffer, type: string): ImageDimensions | null {
  const bytes = new Uint8Array(buffer);
  if (type === "image/png") {
    return readPngDimensions(bytes);
  }
  if (type === "image/jpeg") {
    return readJpegDimensions(bytes);
  }
  if (type === "image/webp") {
    return readWebpDimensions(bytes);
  }
  return null;
}

function validateDimensions(dimensions: ImageDimensions): void {
  const { width, height } = dimensions;
  if (
    width < 1 ||
    height < 1 ||
    width > MAX_LOGO_SIDE ||
    height > MAX_LOGO_SIDE ||
    width * height > MAX_LOGO_PIXELS
  ) {
    throw new LogoValidationError(
      "Choose an image with smaller dimensions (up to 4 megapixels).",
    );
  }
}

async function decodeWithBrowser(file: File): Promise<DecodedImage> {
  return createImageBitmap(file);
}

export async function inspectLogoFile(
  file: File,
  decode: LogoDecoder = decodeWithBrowser,
  signal?: AbortSignal,
): Promise<ImageDimensions> {
  if (!ACCEPTED_LOGO_TYPES.has(file.type)) {
    throw new LogoValidationError("Choose an image file in PNG, JPEG, or WebP format.");
  }
  if (file.size > MAX_LOGO_BYTES) {
    throw new LogoValidationError("Choose an image smaller than 5 MB.");
  }

  const buffer = await readArrayBuffer(file, signal);
  const dimensions = readDimensions(buffer, file.type);
  if (!dimensions) {
    throw new LogoValidationError(`Choose a valid ${file.type.replace("image/", "").toUpperCase()} image.`);
  }
  validateDimensions(dimensions);

  let decoded: DecodedImage;
  try {
    decoded = await decode(file);
  } catch {
    throw new LogoValidationError("We couldn't decode that image. Try another file.");
  }

  try {
    const matchesHeader =
      decoded.width === dimensions.width && decoded.height === dimensions.height;
    const matchesOrientedJpeg =
      file.type === "image/jpeg" &&
      decoded.width === dimensions.height &&
      decoded.height === dimensions.width;
    if (!matchesHeader && !matchesOrientedJpeg) {
      throw new LogoValidationError("The image dimensions are invalid. Try another file.");
    }
  } finally {
    decoded.close();
  }

  return dimensions;
}
