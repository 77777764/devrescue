import { useState, type DragEvent } from "react";

const textFile = (file: File) => /\.(?:log|txt)$/i.test(file.name) || file.type.startsWith("text/");
const carriesFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes("Files");

/**
 * Drop one local .log, .txt or text/* file on an element and hand it to the same
 * reader as the file picker. Dragged text and links keep the browser's default,
 * and `active` is true while a file is over the element.
 */
export function useFileDrop(open: (file: File, target: HTMLElement) => void, reject: () => void) {
  const [active, setActive] = useState(false);
  return {
    active,
    handlers: {
      onDragOver(event: DragEvent<HTMLElement>) {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        setActive(true);
      },
      onDragLeave() {
        setActive(false);
      },
      onDrop(event: DragEvent<HTMLElement>) {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        setActive(false);
        const file = event.dataTransfer.files[0];
        if (file && textFile(file)) open(file, event.currentTarget);
        else reject();
      },
    },
  };
}
