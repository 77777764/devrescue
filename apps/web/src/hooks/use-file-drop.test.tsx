import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useFileDrop } from "./use-file-drop";

function Harness({
  open,
  reject,
}: {
  open: (file: File, target: HTMLElement) => void;
  reject: () => void;
}) {
  const drop = useFileDrop(open, reject);
  return <textarea aria-label="Log" data-active={drop.active} {...drop.handlers} />;
}

const files = (...items: File[]) => ({ types: ["Files"], files: items });
const log = new File(["ERROR something\n"], "ci.log", { type: "" });

function dispatch(kind: "dragOver" | "drop", target: HTMLElement, dataTransfer: object) {
  const event = createEvent[kind](target, { dataTransfer });
  fireEvent(target, event);
  return event;
}

describe("file drop", () => {
  it("opens a dropped log file with the element and highlights while dragging", () => {
    const open = vi.fn();
    const reject = vi.fn();
    render(<Harness open={open} reject={reject} />);
    const box = screen.getByLabelText("Log");
    expect(dispatch("dragOver", box, files(log)).defaultPrevented).toBe(true);
    expect(box.getAttribute("data-active")).toBe("true");
    expect(dispatch("drop", box, files(log, new File(["x"], "b.txt"))).defaultPrevented).toBe(true);
    expect(box.getAttribute("data-active")).toBe("false");
    expect(open).toHaveBeenCalledExactlyOnceWith(log, box);
    expect(reject).not.toHaveBeenCalled();
  });

  it("accepts .txt and text/* files and rejects other files", () => {
    const open = vi.fn();
    const reject = vi.fn();
    render(<Harness open={open} reject={reject} />);
    const box = screen.getByLabelText("Log");
    dispatch("drop", box, files(new File(["x"], "NOTES.TXT")));
    dispatch("drop", box, files(new File(["x"], "output", { type: "text/plain" })));
    dispatch("drop", box, files(new File(["x"], "screenshot.png", { type: "image/png" })));
    dispatch("drop", box, files());
    expect(open.mock.calls.map(([file]) => file.name)).toEqual(["NOTES.TXT", "output"]);
    expect(reject).toHaveBeenCalledTimes(2);
  });

  it("leaves dragged text to the browser and clears the highlight on leave", () => {
    const open = vi.fn();
    const reject = vi.fn();
    render(<Harness open={open} reject={reject} />);
    const box = screen.getByLabelText("Log");
    const text = { types: ["text/plain"], files: [] };
    expect(dispatch("dragOver", box, text).defaultPrevented).toBe(false);
    expect(dispatch("drop", box, text).defaultPrevented).toBe(false);
    dispatch("dragOver", box, files(log));
    fireEvent.dragLeave(box);
    expect(box.getAttribute("data-active")).toBe("false");
    expect(open).not.toHaveBeenCalled();
    expect(reject).not.toHaveBeenCalled();
  });
});
