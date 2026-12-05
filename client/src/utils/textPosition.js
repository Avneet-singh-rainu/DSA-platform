// Character-position helpers shared by drawings, reading-progress marks, and
// anything else that needs to stay glued to the rendered article text.
//
// An "offset" is the number of characters from the start of the `.markdown-body`
// root. It is stable when the column rewraps, which viewport pixels are not.

export function caretRectAt(root, offset) {
  if (!root || !Number.isFinite(offset) || offset < 0) return null;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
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
  const walkerEnd = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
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

  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(range.startContainer, range.startOffset);
  return before.toString().length;
}

// Start offset of a selection that lives inside the article root.
export function offsetFromRange(root, range) {
  if (!root || !range) return null;
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    return null;
  }
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(range.startContainer, range.startOffset);
  return before.toString().length;
}

export function textLength(root) {
  if (!root) return 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let total = 0;
  while (walker.nextNode()) total += walker.currentNode.nodeValue.length;
  return total;
}
