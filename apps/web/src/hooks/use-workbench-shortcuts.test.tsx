import { fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it, vi } from "vitest";

import { useWorkbenchShortcuts } from "./use-workbench-shortcuts";

function Harness({ reset }: { reset: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  const filter = useRef<HTMLInputElement>(null);
  useWorkbenchShortcuts(list, filter, reset);
  return (
    <div>
      <input ref={filter} aria-label="Filter" />
      <textarea aria-label="Log" />
      <div ref={list}>
        {["A", "B", "C"].map((name) => (
          <article key={name} data-finding tabIndex={-1} aria-label={name}>
            <button type="button">Copy {name}</button>
          </article>
        ))}
      </div>
    </div>
  );
}

const card = (name: string) => screen.getByRole("article", { name });

describe("workbench shortcuts", () => {
  it("j and k move between finding cards and stop at the ends", () => {
    render(<Harness reset={() => {}} />);
    const keys = ["j", "j", "j", "j", "k", "k", "k"];
    const focused = keys.map((key) => {
      fireEvent.keyDown(document, { key });
      return document.activeElement?.getAttribute("aria-label");
    });
    expect(focused).toEqual(["A", "B", "C", "C", "B", "A", "A"]);
  });

  it("j moves on from a control inside the focused card", () => {
    render(<Harness reset={() => {}} />);
    screen.getByRole("button", { name: "Copy A" }).focus();
    fireEvent.keyDown(document.activeElement!, { key: "j" });
    expect(document.activeElement).toBe(card("B"));
  });

  it("/ focuses the filter instead of typing a slash, and Escape clears the filters", () => {
    const reset = vi.fn();
    render(<Harness reset={reset} />);
    expect(fireEvent.keyDown(document, { key: "/" })).toBe(false);
    expect(document.activeElement).toBe(screen.getByLabelText("Filter"));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("ignores keys typed into fields or held with Ctrl, Alt or Meta", () => {
    const reset = vi.fn();
    render(<Harness reset={reset} />);
    for (const field of [screen.getByLabelText("Log"), screen.getByLabelText("Filter")]) {
      field.focus();
      for (const key of ["j", "k", "/", "Escape"]) fireEvent.keyDown(field, { key });
      expect(document.activeElement).toBe(field);
    }
    (document.activeElement as HTMLElement).blur();
    for (const modifier of ["ctrlKey", "altKey", "metaKey"])
      fireEvent.keyDown(document, { key: "j", [modifier]: true });
    expect(document.activeElement).toBe(document.body);
    expect(reset).not.toHaveBeenCalled();
  });
});
