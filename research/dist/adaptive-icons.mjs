// Static, local artwork from the supplied V4.1 icon set.
const shapes = {
  "home": "<path d=\"M3 10.5 12 3l9 7.5V21h-6.2v-7.2H9.2V21H3z\" />",
  "book": "<path d=\"M12 6C9 3.7 5.8 3.6 2.5 4v15c3.6-.5 6.5 0 9.5 2 3-2 5.9-2.5 9.5-2V4C18 3.6 15 3.7 12 6Z\"/><path d=\"M12 6v15\"/>",
  "layers": "<path d=\"m12 3 9 5-9 5-9-5 9-5Z\"/><path d=\"m3 12 9 5 9-5M3 16l9 5 9-5\"/>",
  "pen": "<path d=\"m4 20 5-1 11-11-4-4L5 15l-1 5Z\"/><path d=\"m14 6 4 4M4 4h7\"/>",
  "search": "<circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m16 16 5 5\"/>",
  "grid": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/>",
  "library": "<path d=\"M3 4h4v16H3zM9 4h4v16H9zM16 5l4-1 2 16-4 1-2-16Z\"/>",
  "type": "<path d=\"m3 20 7-16 7 16M5 15h10\"/><path d=\"M16 17c0-2 5-2 5 0v3M21 18c-4-2-5 4-1 2\"/>",
  "bookmark": "<path d=\"M6 3h12v18l-6-4-6 4z\"/>",
  "chevron": "<path d=\"m9 6 6 6-6 6\"/>",
  "close": "<path d=\"M5 5 19 19M19 5 5 19\"/>",
  "ellipsis": "<circle cx=\"5\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/>",
  "settings": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"m12 2 2 2 3-.2.6 3 2.7 1.3-1.1 2.8 1.1 2.8-2.7 1.3-.6 3-3-.2-2 2-2-2-3 .2-.6-3L3.7 14l1.1-2.8-1.1-2.8L6.4 7l.6-3 3 .2L12 2Z\"/>",
  "check": "<path d=\"m4 12 5 5L20 6\"/>",
  "list": "<path d=\"M9 6h12M9 12h12M9 18h12\"/><circle cx=\"4\" cy=\"6\" r=\"1\"/><circle cx=\"4\" cy=\"12\" r=\"1\"/><circle cx=\"4\" cy=\"18\" r=\"1\"/>"
};
export function icon(name) {
  return `<svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shapes[name]}</svg>`;
}
