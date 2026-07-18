// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const ONE_PIXEL_PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nXsAAAAASUVORK5CYII="),
  (character) => character.charCodeAt(0),
);

describe("QR code logo", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "createImageBitmap",
      vi.fn().mockResolvedValue({ width: 1, height: 1, close: vi.fn() }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("embeds an uploaded image in the generated QR code", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const logo = new File([ONE_PIXEL_PNG], "logo.png", { type: "image/png" });

    await user.type(screen.getByLabelText("Network name (SSID)"), "Guest WiFi");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.upload(screen.getByLabelText("Center logo"), logo);

    await waitFor(() => {
      const embeddedImage = container.querySelector(".card__qr svg image");
      expect(embeddedImage?.getAttribute("href")).toMatch(/^data:image\/png;base64,/);
    });

    expect(screen.getByText("logo.png")).toBeTruthy();
  });

  it("keeps the uploaded logo in the printable card", async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    const { container } = render(<App />);
    const logo = new File([ONE_PIXEL_PNG], "logo.png", { type: "image/png" });

    await user.type(screen.getByLabelText("Network name (SSID)"), "Guest WiFi");
    await user.type(screen.getByLabelText("Password"), "secret123");
    await user.upload(screen.getByLabelText("Center logo"), logo);
    await waitFor(() => expect(container.querySelector(".card__qr svg image")).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: "Print card" }));

    expect(print).toHaveBeenCalledOnce();
    expect(container.querySelector(".card .card__qr svg image")).toBeTruthy();
  });

  it("rejects malformed image content with an allowed MIME type", async () => {
    const user = userEvent.setup();
    const { container } = render(<App />);
    const fakePng = new File(["not a png"], "fake.png", { type: "image/png" });

    await user.upload(screen.getByLabelText("Center logo"), fakePng);

    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Choose a valid PNG image.",
    );
    expect(container.querySelector(".card__qr svg image")).toBeFalsy();
  });

  it("clears the file input when removing a logo so it can be selected again", async () => {
    const user = userEvent.setup();
    render(<App />);
    const logo = new File([ONE_PIXEL_PNG], "logo.png", { type: "image/png" });
    const input = screen.getByLabelText("Center logo");

    await user.upload(input, logo);
    await screen.findByText("logo.png");
    await user.click(screen.getByRole("button", { name: "Remove" }));

    if (!(input instanceof HTMLInputElement)) {
      throw new Error("Center logo control is not an input");
    }
    expect(input.value).toBe("");

    await user.upload(input, logo);
    expect(await screen.findByText("logo.png")).toBeTruthy();
  });

  it("keeps the newest logo when an older decode finishes later", async () => {
    const user = userEvent.setup();
    let finishFirst: (() => void) | undefined;
    const firstDecode = new Promise<{ width: number; height: number; close: () => void }>(
      (resolve) => {
        finishFirst = () => resolve({ width: 1, height: 1, close: vi.fn() });
      },
    );
    const decode = vi.fn((file: File) =>
      file.name === "first.png"
        ? firstDecode
        : Promise.resolve({ width: 1, height: 1, close: vi.fn() }),
    );
    vi.stubGlobal("createImageBitmap", decode);
    render(<App />);
    const input = screen.getByLabelText("Center logo");
    const first = new File([ONE_PIXEL_PNG], "first.png", { type: "image/png" });
    const second = new File([ONE_PIXEL_PNG], "second.png", { type: "image/png" });

    await user.upload(input, first);
    await waitFor(() => expect(decode).toHaveBeenCalledOnce());
    await user.upload(input, second);
    expect(await screen.findByText("second.png")).toBeTruthy();

    finishFirst?.();
    await waitFor(() => expect(screen.queryByText("first.png")).toBeFalsy());
    expect(screen.getByText("second.png")).toBeTruthy();
  });

  it("ignores an older decode failure after a newer logo succeeds", async () => {
    const user = userEvent.setup();
    let failFirst: (() => void) | undefined;
    const firstDecode = new Promise<{ width: number; height: number; close: () => void }>(
      (_resolve, reject) => {
        failFirst = () => reject(new Error("decode failed"));
      },
    );
    const decode = vi.fn((file: File) =>
      file.name === "first.png"
        ? firstDecode
        : Promise.resolve({ width: 1, height: 1, close: vi.fn() }),
    );
    vi.stubGlobal("createImageBitmap", decode);
    render(<App />);
    const input = screen.getByLabelText("Center logo");
    const first = new File([ONE_PIXEL_PNG], "first.png", { type: "image/png" });
    const second = new File([ONE_PIXEL_PNG], "second.png", { type: "image/png" });

    await user.upload(input, first);
    await waitFor(() => expect(decode).toHaveBeenCalledOnce());
    await user.upload(input, second);
    expect(await screen.findByText("second.png")).toBeTruthy();

    await act(async () => {
      failFirst?.();
      await Promise.resolve();
    });

    expect(screen.queryByRole("alert")).toBeFalsy();
    expect(screen.getByText("second.png")).toBeTruthy();
    if (!(input instanceof HTMLInputElement)) {
      throw new Error("Center logo control is not an input");
    }
    expect(input.value).toContain("second.png");
  });

  it("ignores a replacement decode failure after the logo is removed", async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByLabelText("Center logo");
    const current = new File([ONE_PIXEL_PNG], "current.png", { type: "image/png" });
    const replacement = new File([ONE_PIXEL_PNG], "replacement.png", { type: "image/png" });

    await user.upload(input, current);
    expect(await screen.findByText("current.png")).toBeTruthy();

    let failReplacement: (() => void) | undefined;
    const decode = vi.fn(
      () =>
        new Promise<{ width: number; height: number; close: () => void }>(
          (_resolve, reject) => {
            failReplacement = () => reject(new Error("decode failed"));
          },
        ),
    );
    vi.stubGlobal("createImageBitmap", decode);
    await user.upload(input, replacement);
    await waitFor(() => expect(decode).toHaveBeenCalledOnce());
    await user.click(screen.getByRole("button", { name: "Remove" }));

    await act(async () => {
      failReplacement?.();
      await Promise.resolve();
    });

    expect(screen.queryByRole("alert")).toBeFalsy();
    expect(screen.queryByText("current.png")).toBeFalsy();
  });

  it("rejects non-image files", async () => {
    render(<App />);
    const textFile = new File(["not an image"], "notes.txt", { type: "text/plain" });

    const input = screen.getByLabelText("Center logo");
    fireEvent.change(input, { target: { files: [textFile] } });

    expect((await screen.findByRole("alert")).textContent).toContain("Choose an image file");
  });
});
