// Character-position helpers shared by drawings, reading-progress marks, and
// anything else that needs to stay glued to the rendered article text.
//
// An "offset" is the number of characters from the start of the `.markdown-body`
// root. It is stable when the column rewraps, which viewport pixels are not.
//
// Reader notes are rendered inline in the article flow, but their text must not
// count toward article offsets — otherwise adding a note would shift every
// highlight and the reading mark. Every walker here skips `[data-note-ui]`.

const NOTE_UI_SELECTOR = "[data-note-ui]";

const insideNote = (node) => {
  const element = node.nodeType === 1 ? node : node.parentElement;
  return Boolean(element?.closest?.(NOTE_UI_SELECTOR));
};

// Text nodes that belong to the article itself (notes excluded).
export function createTextWalker(root) {
  return document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      insideNote(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
}

export function caretRectAt(root, offset) {
  if (!root || !Number.isFinite(offset) || offset < 0) return null;

  const walker = createTextWalker(root);
  let position = 0;

  while (walker.nextNode()) {
    const node = walker.currentNode;
    const length = node.nodeValue.length;
    if (offset <= position + length) {
      const local = Math.max(0, Math.min(length, offset - position));
      const range = document.createRange();
      range.setStart(node, local);
      range.setEnd(node, local);
      const rect = range.getBoundingClientRect();
      if (rect && (rect.height || rect.width || rect.top || rect.left)) {
        return rect;
      }
      const parent = node.parentElement;
      return parent ? parent.getBoundingClientRect() : null;
    }
    position += length;
  }

  // Offset at the very end of the document: pin it to the last text node.
  const walkerEnd = createTextWalker(root);
  let last = null;
  while (walkerEnd.nextNode()) last = walkerEnd.currentNode;
  if (!last) return null;

  const range = document.createRange();
  range.setStart(last, last.nodeValue.length);
  range.setEnd(last, last.nodeValue.length);
  const rect = range.getBoundingClientRect();
  if (rect && (rect.height || rect.width || rect.top || rect.left)) return rect;
  return last.parentElement?.getBoundingClientRect() ?? null;
}

const clampPointOffset = (container, offset) => {
  if (container.nodeType === 3) {
    return Math.max(0, Math.min(container.nodeValue?.length || 0, offset));
  }
  return Math.max(0, Math.min(container.childNodes?.length || 0, offset));
};

// Article-text offset of an arbitrary DOM point. Note text is ignored, so a
// selection that spans an inline note still maps to the right article range.
export function textOffsetOfPoint(root, container, offset) {
  if (!root || !container || !root.contains(container)) return null;

  const local = clampPointOffset(container, offset);
  let point;
  try {
    point = document.createRange();
    point.setStart(container, local);
    point.collapse(true);
  } catch {
    return null;
  }

  const walker = createTextWalker(root);
  let total = 0;

  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node === container) return total + local;

    let comparison;
    try {
      comparison = point.comparePoint(node, 0);
    } catch {
      comparison = 1;
    }
    // -1 means this node starts before the point, so it is fully behind it.
    if (comparison !== -1) break;
    total += node.nodeValue.length;
  }

  return total;
}

// Character offset of the caret nearest a viewport point.
export function textOffsetAt(root, clientX, clientY) {
  if (!root) return null;

  let range = null;
  if (document.caretRangeFromPoint) {
    range = document.caretRangeFromPoint(clientX, clientY);
  } else if (document.caretPositionFromPoint) {
    const position = document.caretPositionFromPoint(clientX, clientY);
    if (position) {
      range = document.createRange();
      range.setStart(position.offsetNode, position.offset);
    }
  }
  if (!range || !root.contains(range.startContainer)) return null;

  return textOffsetOfPoint(root, range.startContainer, range.startOffset);
}

// Start offset of a selection that lives inside the article root.
export function offsetFromRange(root, range) {
  if (!root || !range) return null;
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null;
  }
  return textOffsetOfPoint(root, range.startContainer, range.startOffset);
}

export function textLength(root) {
  if (!root) return 0;
  const walker = createTextWalker(root);
  let total = 0;
  while (walker.nextNode()) total += walker.currentNode.nodeValue.length;
  return total;
}
