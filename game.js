/* loaavvv — Olaf jigsaw puzzle logic
   Reuses the exact original Olaf image (Base64, embedded in index.html) as the
   puzzle source. Each piece is the full image cropped via background-position
   so the original asset is never modified. */

(function () {
  const COLS = 3;
  const ROWS = 3;
  const TOTAL = COLS * ROWS;

  // Original Olaf image source, read from the offscreen image in index.html.
  const olafSource = document.getElementById('olaf-source');
  const OLAF_IMG = olafSource ? olafSource.src : '';

  const board = document.getElementById('puzzle-board');
  const progressText = document.getElementById('progress-text');
  const progressFill = document.getElementById('progress-fill');
  const previewImg = document.getElementById('preview-img');
  const preview = document.getElementById('puzzle-preview');
  const completeCard = document.getElementById('complete-card');
  const btnReset = document.getElementById('btn-reset');
  const btnHint = document.getElementById('btn-hint');
  const btnSurprise = document.getElementById('btn-surprise');

  let pieces = []; // { id, homeIndex, slotIndex, locked }
  let placedCount = 0;
  let selectedId = null;
  let focusIndex = null; // keyboard focus slot index (0-8)
  let isAnimating = false;

  /* ---------- data ---------- */
  function buildPieces() {
    const list = [];
    for (let i = 0; i < TOTAL; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const x = (col / COLS) * 100;
      const y = (row / ROWS) * 100;
      list.push({
        id: i,
        homeIndex: i,
        slotIndex: i,
        locked: false,
        bgPos: `${x}% ${y}%`,
      });
    }
    return list;
  }

  function shuffle(array) {
    const a = array.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function pieceAtSlot(slotIndex) {
    return pieces.find((p) => p.slotIndex === slotIndex && !p.locked);
  }

  function indexOfPiece(id) {
    return pieces.findIndex((p) => p.id === id);
  }

  /* ---------- render ---------- */
  function render({ animate = true } = {}) {
    board.innerHTML = '';
    const fragment = document.createDocumentFragment();

    for (let s = 0; s < TOTAL; s++) {
      const slot = document.createElement('div');
      slot.className = 'piece-slot';
      slot.dataset.slot = s;
      slot.tabIndex = 0;
      slot.setAttribute('role', 'button');
      slot.setAttribute('aria-label', `Kepingan ${String.fromCharCode(65 + piece.id)}, petak ${s + 1}`);

      const piece = pieces.find((p) => p.slotIndex === s);

      const pieceEl = document.createElement('div');
      pieceEl.className = 'piece' + (piece.locked ? ' locked' : '');
      pieceEl.dataset.id = piece.id;
      pieceEl.style.setProperty('--piece-src', `url('${OLAF_IMG}')`);
      pieceEl.style.backgroundPosition = piece.bgPos;

      if (piece.locked) slot.classList.add('locked');

      const label = document.createElement('span');
      label.className = 'piece-label';
      label.textContent = String.fromCharCode(65 + piece.id); // A-I
      pieceEl.appendChild(label);

      const home = document.createElement('div');
      home.className = 'piece-board-slot';
      slot.appendChild(home);
      slot.appendChild(pieceEl);

      // mouse drag
      slot.addEventListener('mousedown', onMouseDown, { passive: false });
      slot.addEventListener('click', onSlotClick);
      // touch drag
      slot.addEventListener('touchstart', onTouchStart, { passive: false });
      slot.addEventListener('touchend', onTouchEnd, { passive: false });
      // keyboard navigation
      slot.addEventListener('keydown', onSlotKeyDown);

      fragment.appendChild(slot);
    }

    board.appendChild(fragment);
    updateProgress();
  }

  function updateProgress() {
    placedCount = pieces.filter((p) => p.locked).length;
    if (progressText) progressText.textContent = `${placedCount} / ${TOTAL} tersusun`;
    if (progressFill) progressFill.style.width = `${(placedCount / TOTAL) * 100}%`;
    if (placedCount === TOTAL && !isAnimating) {
      isAnimating = true;
      setTimeout(showCompletion, 300);
    }
  }

  /* ---------- input: tap-to-select / swap ---------- */
  function highlightSelection() {
    document.querySelectorAll('.piece').forEach((el) => {
      const id = Number(el.dataset.id);
      const active = selectedId === id;
      el.style.opacity = selectedId === null || active ? '1' : '0.55';
      el.style.transform = active ? 'scale(1.07)' : '';
      el.style.boxShadow = active ? '0 0 0 4px var(--berry)' : '';
      el.classList.toggle('is-selected', active);
    });
  }

  function swapPieces(idA, idB) {
    if (idA === idB) return;
    const a = pieces[indexOfPiece(idA)];
    const b = pieces[indexOfPiece(idB)];
    const tmp = a.slotIndex;
    a.slotIndex = b.slotIndex;
    b.slotIndex = tmp;
    flipPieces([idA, idB], () => {
      checkLocks();
    });
  }

  function movePieceToSlot(id, slotIndex) {
    const p = pieces[indexOfPiece(id)];
    const occupant = pieceAtSlot(slotIndex);
    if (occupant && occupant.id !== id) {
      occupant.slotIndex = p.slotIndex;
    }
    p.slotIndex = slotIndex;
    flipPieces([id, occupant && occupant.id], () => {
      checkLocks();
    });
  }

  /* FLIP swap animation: read rects → mutate → invert → play back */
  function flipPieces(ids, onDone) {
    const validIds = ids.filter((id) => id != null);
    if (!validIds.length || isAnimating) {
      onDone && onDone();
      return;
    }
    isAnimating = true;

    const els = {};
    validIds.forEach((id) => {
      const el = document.querySelector(`.piece[data-id="${id}"]`);
      if (el) els[id] = el;
    });

    // First: read current (old) rects
    const oldRects = {};
    validIds.forEach((id) => {
      oldRects[id] = els[id] ? els[id].getBoundingClientRect() : null;
    });

    // Mutate DOM
    render({ animate: false });

    // Second: read new rects and invert
    validIds.forEach((id) => {
      const el = els[id];
      const old = oldRects[id];
      const nw = el.getBoundingClientRect();
      if (!old || !nw) return;
      const dx = old.left - nw.left;
      const dy = old.top - nw.top;
      el.style.setProperty('--flip-x', `${dx}px`);
      el.style.setProperty('--flip-y', `${dy}px`);
      el.classList.add('flip-moving');
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          el.style.transform = '';
        });
      });
    });

    const last = validIds[validIds.length - 1];
    const lastEl = els[last];
    const handle = (e) => {
      if (e.propertyName === 'transform' && e.target === lastEl) {
        lastEl.removeEventListener('transitionend', handle);
        lastEl.classList.remove('flip-moving');
        lastEl.style.removeProperty('--flip-x');
        lastEl.style.removeProperty('--flip-y');
        isAnimating = false;
        onDone && onDone();
      }
    };
    if (lastEl) {
      lastEl.addEventListener('transitionend', handle);
      setTimeout(() => {
        // fallback if transitionend never fires
        if (isAnimating) {
          lastEl.removeEventListener('transitionend', handle);
          lastEl.classList.remove('flip-moving');
          lastEl.style.removeProperty('--flip-x');
          lastEl.style.removeProperty('--flip-y');
          isAnimating = false;
          onDone && onDone();
        }
      }, 700);
    } else {
      isAnimating = false;
      onDone && onDone();
    }
  }

  function checkLocks() {
    let anyChange = false;
    for (const p of pieces) {
      const shouldLock = p.slotIndex === p.homeIndex;
      if (shouldLock && !p.locked) {
        p.locked = true;
        anyChange = true;
      }
    }
    if (anyChange) updateProgress();
    if (placedCount === TOTAL && !isAnimating) {
      isAnimating = true;
      setTimeout(showCompletion, 300);
    }
  }

  /* ---------- drag / touch ---------- */
  let dragFrom = null;
  let touchIdentifier = null;

  function onMouseDown(e) {
    if (e.button !== 0) return;
    const slot = e.currentTarget;
    const id = Number(slot.querySelector('.piece').dataset.id);
    const piece = pieces[indexOfPiece(id)];
    if (piece.locked) return;
    e.preventDefault();
    dragFrom = { id, slotIndex: piece.slotIndex, startX: e.clientX, startY: e.clientY };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    selectedId = id;
    highlightSelection();
  }

  function onMouseMove(e) {
    if (!dragFrom) return;
    const dx = Math.abs(e.clientX - dragFrom.startX);
    const dy = Math.abs(e.clientY - dragFrom.startY);
    if (dx < 12 && dy < 12) return;
    const pieceEl = document.querySelector(`.piece[data-id="${dragFrom.id}"]`);
    if (pieceEl) pieceEl.classList.add('is-dragging');
  }

  function onMouseUp(e) {
    if (!dragFrom) {
      cleanupDrag();
      return;
    }
    const pieceEl = document.querySelector(`.piece[data-id="${dragFrom.id}"]`);
    if (pieceEl) pieceEl.classList.remove('is-dragging');

    const dx = Math.abs(e.clientX - dragFrom.startX);
    const dy = Math.abs(e.clientY - dragFrom.startY);
    if (dx > 12 || dy > 12) {
      const target = slotFromPoint(e.clientX, e.clientY);
      if (target !== null && target !== dragFrom.slotIndex) {
        movePieceToSlot(dragFrom.id, target);
      }
    }
    cleanupDrag();
  }

  function onTouchStart(e) {
    const slot = e.currentTarget;
    const id = Number(slot.querySelector('.piece').dataset.id);
    const piece = pieces[indexOfPiece(id)];
    if (piece.locked) return;
    touchIdentifier = e.changedTouches[0].identifier;
    dragFrom = {
      id,
      slotIndex: piece.slotIndex,
      startX: e.changedTouches[0].clientX,
      startY: e.changedTouches[0].clientY,
    };
    selectedId = id;
    highlightSelection();
    e.preventDefault(); // prevent scroll while dragging pieces
  }

  function onTouchEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier !== touchIdentifier) continue;
      const pieceEl = document.querySelector(`.piece[data-id="${dragFrom && dragFrom.id}"]`);
      if (pieceEl) pieceEl.classList.remove('is-dragging');
      if (dragFrom) {
        const dx = Math.abs(t.clientX - dragFrom.startX);
        const dy = Math.abs(t.clientY - dragFrom.startY);
        if (dx > 12 || dy > 12) {
          const target = slotFromPoint(t.clientX, t.clientY);
          if (target !== null && target !== dragFrom.slotIndex) {
            movePieceToSlot(dragFrom.id, target);
          }
        }
      }
      dragFrom = null;
      touchIdentifier = null;
    }
  }

  function cleanupDrag() {
    dragFrom = null;
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  }

  function slotFromPoint(x, y) {
    const rect = board.getBoundingClientRect();
    const col = Math.floor(((x - rect.left) / rect.width) * COLS);
    const row = Math.floor(((y - rect.top) / rect.height) * ROWS);
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
    return row * COLS + col;
  }

  function onSlotClick(e) {
    if (isAnimating) return;
    e.preventDefault();
    const slot = e.currentTarget;
    const id = Number(slot.querySelector('.piece').dataset.id);
    const piece = pieces[indexOfPiece(id)];
    if (piece.locked) return;

    if (selectedId === null) {
      selectedId = id;
      highlightSelection();
      return;
    }
    if (selectedId === id) {
      selectedId = null;
      highlightSelection();
      return;
    }
    swapPieces(selectedId, id);
    selectedId = null;
    highlightSelection();
  }

  /* ---------- keyboard ---------- */
  function focusSlot(index) {
    if (index < 0 || index >= TOTAL) return;
    focusIndex = index;
    const slot = board.querySelector(`.piece-slot[data-slot="${index}"]`);
    if (slot) slot.focus();
    const piece = pieces.find((p) => p.slotIndex === index);
    if (piece) {
      selectedId = piece.id;
      highlightSelection();
    }
  }

  function onSlotKeyDown(e) {
    if (isAnimating) return;
    const slot = e.currentTarget;
    const index = Number(slot.dataset.slot);
    const id = Number(slot.querySelector('.piece').dataset.id);
    const piece = pieces[indexOfPiece(id)];

    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowUp':
        e.preventDefault();
        focusSlot(index - 1);
        break;
      case 'ArrowRight':
      case 'ArrowDown':
        e.preventDefault();
        focusSlot(index + 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        onSlotClick.call(slot, e);
        break;
    }
  }

  /* ---------- controls ---------- */
  function resetPuzzle() {
    if (isAnimating) return;
    pieces = shuffle(buildPieces());
    pieces.forEach((p, i) => { p.slotIndex = i; });
    if (pieces.every((p) => p.slotIndex === p.homeIndex)) {
      pieces = shuffle(pieces);
      pieces.forEach((p, i) => { p.slotIndex = i; });
    }
    placedCount = 0;
    selectedId = null;
    isAnimating = false;
    completeCard.classList.remove('visible');
    clearConfetti();
    highlightSelection();
    previewImg.classList.remove('hidden');
    preview.classList.remove('is-peeking');
    previewImg.src = OLAF_IMG;
    setTimeout(() => { previewImg.classList.add('hidden'); }, 2200);
    render();
    checkLocks();
    // deal animation handled by entry stagger via CSS classes added below
    dealPieces();
  }

  function dealPieces() {
    // stagger entrance: each piece slot gets a small delay fade-in
    const slots = board.querySelectorAll('.piece-slot');
    slots.forEach((slot, i) => {
      slot.style.animation = 'none';
      slot.offsetHeight; // force reflow
      slot.style.animation = `piece-deal 0.55s ${varEase()} ${i * 0.06}s both`;
    });
  }

  function varEase() { return 'cubic-bezier(0.22, 1, 0.36, 1)'; }

  function hint() {
    if (isAnimating) return;
    const target = pieces.find((p) => !p.locked);
    if (!target) return;
    const slotEls = board.querySelectorAll('.piece-slot');
    const homeEl = slotEls[target.homeIndex];
    homeEl.classList.add('is-hint');
    setTimeout(() => homeEl.classList.remove('is-hint'), 1000);
  }

  function peekPreview() {
    if (isAnimating) return;
    previewImg.classList.remove('hidden');
    preview.classList.add('is-peeking');
    setTimeout(() => {
      previewImg.classList.add('hidden');
      preview.classList.remove('is-peeking');
    }, 2200);
  }

  /* ---------- completion ---------- */
  function showCompletion() {
    const confetti = document.getElementById('confetti');
    burstConfetti(confetti);
    completeCard.classList.add('visible');
    updateProgress();
  }

  function burstConfetti(container) {
    if (!container) return;
    const emojis = ['❄', '❆', '✦', '✧', '❅'];
    const colors = ['#c05a8a', '#f4cb76', '#c9e7f4', '#f9e2ec', '#fffdf7'];
    const count = 60;
    container.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'confetti-piece';
      p.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      p.style.left = Math.random() * 100 + 'vw';
      p.style.fontSize = (10 + Math.random() * 14) + 'px';
      p.style.setProperty('--tx', (Math.random() - 0.5) * 160 + 'vw');
      p.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      p.style.animationDuration = (1.5 + Math.random() * 1.4) + 's';
      p.style.animationDelay = (Math.random() * 0.6) + 's';
      p.style.color = colors[Math.floor(Math.random() * colors.length)];
      container.appendChild(p);
    }
    setTimeout(() => { container.innerHTML = ''; }, 3200);
  }

  function clearConfetti() {
    const confetti = document.getElementById('confetti');
    if (confetti) confetti.innerHTML = '';
  }

  /* ---------- reveal curtain -> birthday ---------- */
  function openSurprise() {
    if (isAnimating) return;
    isAnimating = true;
    const curtain = document.getElementById('reveal-curtain');
    const sparkle = document.getElementById('curtain-sparkle');
    curtain.classList.add('active');
    // wait for curtain to open then navigate
    setTimeout(() => {
      window.location.href = 'birthday.html';
    }, 1100);
  }

  /* ---------- stage transition ---------- */
  const stageWelcome = document.getElementById('stage-welcome');
  const stagePuzzle = document.getElementById('stage-puzzle');
  const btnPlay = document.getElementById('btn-play');

  function enterPuzzle() {
    if (!stageWelcome || !stagePuzzle) return;
    stageWelcome.classList.add('fade-out');
    setTimeout(() => {
      stageWelcome.style.display = 'none';
      stagePuzzle.classList.add('visible');
      window.scrollTo(0, 0);
      resetPuzzle();
    }, 500);
  }

  /* ---------- staggered entrance for hero ---------- */
  function staggerEntrance() {
    const nodes = [
      document.querySelector('.olaf-wrap'),
      document.querySelector('.welcome-eyebrow'),
      document.querySelector('h1'),
      document.querySelector('.welcome-age'),
      document.querySelector('.welcome-note'),
      document.querySelector('.btn-play'),
    ];
    nodes.forEach((node, i) => {
      if (!node) return;
      node.classList.add('fade-in');
      node.style.animationDelay = `${i * 0.12}s`;
    });
  }

  /* ---------- init ---------- */
  function init() {
    previewImg.src = OLAF_IMG;
    previewImg.alt = 'Olaf utuh';
    preview.setAttribute('data-caption', 'Klik untuk melihat Olaf utuh sebentar');
    // brief full-image preview, then hide
    setTimeout(() => { previewImg.classList.add('hidden'); }, 2200);

    pieces = shuffle(buildPieces());
    pieces.forEach((p, i) => { p.slotIndex = i; });
    if (pieces.every((p) => p.slotIndex === p.homeIndex)) {
      pieces = shuffle(pieces);
      pieces.forEach((p, i) => { p.slotIndex = i; });
    }
    render();
    checkLocks();
    focusSlot(0);

    staggerEntrance();

    if (btnPlay) btnPlay.addEventListener('click', enterPuzzle);
    if (btnReset) btnReset.addEventListener('click', resetPuzzle);
    if (btnHint) btnHint.addEventListener('click', hint);
    if (btnSurprise) btnSurprise.addEventListener('click', openSurprise);
    if (preview) {
      preview.addEventListener('click', peekPreview);
      preview.addEventListener('keydown', (e) => { if (e.key === 'Enter') peekPreview(); });
    }

    // reduced motion: skip deals & confetti complexity
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.querySelectorAll('.piece-slot').forEach((s) => { s.style.animation = 'none'; });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
