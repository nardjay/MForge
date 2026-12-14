/* ==============================================================
 * MESHFORGE 3D - Section 11f - Code editor controls, mobile tabs, shortcuts
 * ============================================================== */
'use strict';

// Code Editor Controls
const codeEditor = document.getElementById('code-editor');
let codeAutosaveTimer = null;
codeEditor.addEventListener('input', () => {
  clearTimeout(codeAutosaveTimer);
  codeAutosaveTimer = setTimeout(autosaveLocal, 600);
});
codeEditor.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    executeModelCode(codeEditor.value, document.getElementById('chk-replace-scene').checked);
    return;
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    const start = codeEditor.selectionStart;
    const end = codeEditor.selectionEnd;
    codeEditor.value = codeEditor.value.substring(0, start) + '  ' + codeEditor.value.substring(end);
    codeEditor.selectionStart = codeEditor.selectionEnd = start + 2;
    autosaveLocal();
  }
});

document.getElementById('btn-run-code').addEventListener('click', () => {
  executeModelCode(codeEditor.value, document.getElementById('chk-replace-scene').checked);
});

document.getElementById('btn-save-js').addEventListener('click', () => {
  const fname = getActiveModelName() + '.js';
  downloadBlob(new Blob([codeEditor.value], { type: 'application/javascript' }), fname);
  showToast('Saved ' + fname, 'success');
});

document.getElementById('btn-clear-code').addEventListener('click', () => {
  codeEditor.value = '';
  autosaveLocal();
});

document.getElementById('btn-clear-console').addEventListener('click', () => {
  document.getElementById('console-log').innerHTML = '';
});

// Mobile Tabs
document.querySelectorAll('.mobile-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.mobile-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('workspace').dataset.mobileTab = tab.dataset.tab;
    onResize();
  });
});

// Global Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement && document.activeElement.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    if (e.shiftKey) redo(); else undo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redo();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    document.getElementById('btn-duplicate').click();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
    e.preventDefault();
    copySelection();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
    e.preventDefault();
    pasteClipboard();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') {
    e.preventDefault();
    document.getElementById('btn-group-selected').click();
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    document.getElementById('btn-delete').click();
  } else if (!(e.ctrlKey || e.metaKey || e.altKey) && (e.key.toLowerCase() === 'q' || e.key === '1')) setTool('select');
  else if (!(e.ctrlKey || e.metaKey || e.altKey) && (e.key.toLowerCase() === 'w' || e.key === '2')) setTool('translate');
  else if (!(e.ctrlKey || e.metaKey || e.altKey) && (e.key.toLowerCase() === 'e' || e.key === '3')) setTool('rotate');
  else if (!(e.ctrlKey || e.metaKey || e.altKey) && (e.key.toLowerCase() === 'r' || e.key === '4')) setTool('scale');
  else if (!(e.ctrlKey || e.metaKey || e.altKey) && (e.key.toLowerCase() === 'v' || e.key === '5')) setTool('vertex');
  else if (!(e.ctrlKey || e.metaKey || e.altKey) && e.key.toLowerCase() === 'f') frameObject(getPrimarySelected() || modelRoot);
});
