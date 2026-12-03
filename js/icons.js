/* Biểu tượng nét mảnh, tự vẽ cho app này (khung 24×24, nét 1.75).
   Dùng: Icons.svg('merge') → chuỗi <svg>. */
(function () {
  'use strict';

  const P = {
    home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
    workspace: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M3 12h18"/>',
    merge: '<path d="M6 3v4a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3"/><path d="M12 13v8"/><path d="m9 18 3 3 3-3"/>',
    split: '<path d="M12 3v8"/><path d="M12 11 6 17v4"/><path d="m12 11 6 6v4"/><path d="m9 6 3-3 3 3"/>',
    convert: '<path d="M4 9a8 8 0 0 1 14-4l2 2"/><path d="M20 3v4h-4"/><path d="M20 15a8 8 0 0 1-14 4l-2-2"/><path d="M4 21v-4h4"/>',
    collage: '<rect x="3" y="3" width="8" height="10" rx="1.5"/><rect x="13" y="3" width="8" height="6" rx="1.5"/><rect x="13" y="11" width="8" height="10" rx="1.5"/><rect x="3" y="15" width="8" height="6" rx="1.5"/>',
    resize: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 15 15 9"/><path d="M11 9h4v4"/><path d="M13 15H9v-4"/>',
    scan: '<path d="M3 8V5a2 2 0 0 1 2-2h3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M21 16v3a2 2 0 0 1-2 2h-3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M7 12h10"/>',
    read: '<path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z"/><path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z"/>',
    comparePdf: '<path d="M4 4h6l3 3v11H4z"/><path d="M11 9h3l3 3v8H8v-2"/><path d="M7 11h3"/><path d="M7 14h3"/>',
    compareText: '<path d="M4 6h10"/><path d="M4 12h7"/><path d="M4 18h10"/><path d="M17 9v6"/><path d="M14 12h6"/>',
    menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
    close: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    tools: '<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15 12l-3-3z"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>'
  };

  function svg(name, size) {
    const s = size || 20;
    return '<svg class="icon" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor"' +
      ' stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[name] || '') + '</svg>';
  }

  window.Icons = { svg: svg };
})();
