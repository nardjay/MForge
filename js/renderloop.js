/* ==============================================================
 * MESHFORGE 3D - Section 12 - Resize & on-demand render loop
 * ============================================================== */
'use strict';

/* =========================================================================
   12. RESIZE & ANIMATION LOOP + INITIAL BOOT
   ========================================================================= */
function onResize() {
  const w = viewportWrap.clientWidth;
  const h = viewportWrap.clientHeight;
  if (w > 0 && h > 0) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    requestRender(10);
  }
}

const resizeObserver = new ResizeObserver(onResize);
resizeObserver.observe(viewportWrap);
window.addEventListener('resize', onResize);

let needsRender = true;
let renderHoldFrames = 20;
function requestRender(frames = 15) {
  needsRender = true;
  renderHoldFrames = Math.max(renderHoldFrames, frames);
}

// Hook UI/controls to trigger render only when needed
canvas.addEventListener('pointermove', () => requestRender(45));
canvas.addEventListener('pointerdown', () => requestRender(50));
canvas.addEventListener('wheel', () => requestRender(60), { passive: true });
canvas.addEventListener('touchmove', () => requestRender(50), { passive: true });
transformControls.addEventListener('objectChange', () => requestRender(10));

const origRefreshAllUI = refreshAllUI;
refreshAllUI = function() {
  origRefreshAllUI();
  requestRender(10);
};

