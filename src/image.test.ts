// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { inspectLogoFile, LogoValidationError } from "./image";

const ONE_PIXEL_PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXsAAAAASUVORK5CYII="),
  (character) => character.charCodeAt(0),
);

function pngWithDimensions(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(24));
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  bytes.set([0, 0, 0, 13, 73, 72, 68, 82], 8);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function webpWithDimensions(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(30));
  bytes.set([82, 73, 70, 70], 0);
  bytes.set([22, 0, 0, 0], 4);
  bytes.set([87, 69, 66, 80, 86, 80, 56, 88], 8);
  bytes.set([10, 0, 0, 0], 16);
  const widthMinusOne = width - 1;
  const heightMinusOne = height - 1;
  bytes.set([
    widthMinusOne & 255,
    (widthMinusOne >> 8) & 255,
    (widthMinusOne >> 16) & 255,
  ], 24);
  bytes.set([
    heightMinusOne & 255,
    (heightMinusOne >> 8) & 255,
    (heightMinusOne >> 16) & 255,
  ], 27);
  return bytes;
}

function jpegWithDimensions(width: number, height: number): Uint8Array<ArrayBuffer> {
  const values = [
    255, 216,
    255, 192, 0, 17, 8,
    (height >> 8) & 255, height & 255,
    (width >> 8) & 255, width & 255,
    3, 1, 17, 0, 2, 17, 0, 3, 17, 0,
    255, 217,
  ];
  const bytes = new Uint8Array(new ArrayBuffer(values.length));
  bytes.set(values);
  return bytes;
}

describe("inspectLogoFile", () => {
  it("accepts a decodable image whose real dimensions match its header", async () => {
    const close = vi.fn();
    const decode = vi.fn().mockResolvedValue({ width: 1, height: 1, close });
    const file = new File([ONE_PIXEL_PNG], "logo.png", { type: "image/png" });

    await expect(inspectLogoFile(file, decode)).resolves.toEqual({ width: 1, height: 1 });
    expect(close).toHaveBeenCalledOnce();
  });

  it("accepts a JPEG with valid header dimensions", async () => {
    const close = vi.fn();
    const decode = vi.fn().mockResolvedValue({ width: 3, height: 2, close });
    const file = new File([jpegWithDimensions(3, 2)], "logo.jpg", { type: "image/jpeg" });

    await expect(inspectLogoFile(file, decode)).resolves.toEqual({ width: 3, height: 2 });
  });

  it("accepts a JPEG when browser decoding applies EXIF-style orientation", async () => {
    const close = vi.fn();
    const decode = vi.fn().mockResolvedValue({ width: 2, height: 3, close });
    const file = new File([jpegWithDimensions(3, 2)], "rotated.jpg", { type: "image/jpeg" });

    await expect(inspectLogoFile(file, decode)).resolves.toEqual({ width: 3, height: 2 });
    expect(close).toHaveBeenCalledOnce();
  });

  it("accepts a WebP with valid header dimensions", async () => {
    const close = vi.fn();
    const decode = vi.fn().mockResolvedValue({ width: 3, height: 2, close });
    const file = new File([webpWithDimensions(3, 2)], "logo.webp", { type: "image/webp" });

    await expect(inspectLogoFile(file, decode)).resolves.toEqual({ width: 3, height: 2 });
  });

  it("rejects malformed content even when the MIME type says PNG", async () => {
    const decode = vi.fn();
    const file = new File(["not a png"], "fake.png", { type: "image/png" });

    await expect(inspectLogoFile(file, decode)).rejects.toBeInstanceOf(LogoValidationError);
    expect(decode).not.toHaveBeenCalled();
  });

  it("rejects oversized pixel dimensions before decoding", async () => {
    const decode = vi.fn();
    const file = new File([pngWithDimensions(5000, 5000)], "huge.png", {
      type: "image/png",
    });

    await expect(inspectLogoFile(file, decode)).rejects.toThrow("smaller dimensions");
    expect(decode).not.toHaveBeenCalled();
  });

  it("rejects a file the browser cannot decode", async () => {
    const decode = vi.fn().mockRejectedValue(new Error("decode failed"));
    const file = new File([ONE_PIXEL_PNG], "broken.png", { type: "image/png" });

    await expect(inspectLogoFile(file, decode)).rejects.toThrow("couldn't decode");
  });
});
