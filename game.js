/* loaavvv — Olaf jigsaw puzzle logic
   Reuses the exact original Olaf image (Base64, embedded in the page) as the
   puzzle source. Each piece is the full image cropped via background-position
   so the original asset is never modified. */
(function () {
  const COLS = 3;
  const ROWS = 3;
  const TOTAL = COLS * ROWS;

  // The original Olaf image source, read from the offscreen image in index.html.
  // This is the exact same Base64 asset used in birthday.html — untouched.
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

  // pieces[i] = { id, homeIndex (correct slot), slotIndex (current slot), locked }
  let pieces = [];
  let placedCount = 0;
  let selectedId = null; // for tap-to-swap
  let isAnimating = false;

  // Build piece data: home index maps to background-position for that crop
  function buildPieces() {
    const list = [];
    for (let i = 0; i < TOTAL; i++) {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      // background-position (x%, y%) to show this piece's crop of the full image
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
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  function pieceAtSlot(slotIndex) {
    return pieces.find((p) => p.slotIndex === slotIndex && !p.locked);
  }

  function render() {
    board.innerHTML = '';
    // create slots in home order; each slot holds whatever piece is currently there
    for (let s = 0; s < TOTAL; s++) {
      const slot = document.createElement('div');
      slot.className = 'piece-slot';
      slot.dataset.slot = s;

      const piece = pieces.find((p) => p.slotIndex === s);

      const pieceEl = document.createElement('div');
      pieceEl.className = 'piece' + (piece.locked ? ' locked' : '');
      pieceEl.dataset.id = piece.id;
      pieceEl.style.setProperty('--piece-src', `url('${OLAF_IMG}')`);
      pieceEl.style.backgroundPosition = piece.bgPos;

      if (piece.locked) {
        slot.classList.add('locked');
      }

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

      board.appendChild(slot);
    }

    updateProgress();
  }

  function updateProgress() {
    placedCount = pieces.filter((p) => p.locked).length;
    if (progressText) progressText.textContent = `${placedCount} / ${TOTAL} tersusun`;
    if (progressFill) progressFill.style.width = `${(placedCount / TOTAL) * 100}%`;
  }

  function indexOfPiece(id) {
    return pieces.findIndex((p) => p.id === id);
  }

  function swapPieces(idA, idB) {
    if (idA === idB) return;
    const a = pieces[indexOfPiece(idA)];
    const b = pieces[indexOfPiece(idB)];
    const tmp = a.slotIndex;
    a.slotIndex = b.slotIndex;
    b.slotIndex = tmp;
    checkLocks();
    render();
  }

  function movePieceToSlot(id, slotIndex) {
    const p = pieces[indexOfPiece(id)];
    const occupant = pieceAtSlot(slotIndex);
    if (occupant && occupant.id !== id) {
      occupant.slotIndex = p.slotIndex;
    }
    p.slotIndex = slotIndex;
    checkLocks();
    render();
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
      setTimeout(showCompletion, 350);
    }
  }

  /* ---------------------------------------------------------------- input */
  let dragFrom = null; // {id, slotIndex, startX, startY}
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
    const dx = e.clientX - dragFrom.startX;
    const dy = e.clientY - dragFrom.startY;
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
    // treat as a drag to swap: drop onto nearest other slot handled on mouseup
    // mark piece visually as dragging
    const pieceEl = document.querySelector(`.piece[data-id="${dragFrom.id}"]`);
    if (pieceEl) pieceEl.classList.add('dragging');
  }

  function onMouseUp(e) {
    if (!dragFrom) {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      return;
    }
    const pieceEl = document.querySelector(`.piece[data-id="${dragFrom.id}"]`);
    if (pieceEl) pieceEl.classList.remove('dragging');

    const dx = e.clientX - dragFrom.startX;
    const dy = e.clientY - dragFrom.startY;
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
      // find slot under the release point
      const target = slotFromPoint(e.clientX, e.clientY);
      if (target !== null && target !== dragFrom.slotIndex) {
        movePieceToSlot(dragFrom.id, target);
      }
    } else {
      // short press → handled by click for tap-to-select/swap
    }
    dragFrom = null;
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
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
    e.preventDefault(); // prevent scrolling while dragging pieces
  }

  function onTouchEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier !== touchIdentifier) continue;
      const pieceEl = document.querySelector(`.piece[data-id="${dragFrom && dragFrom.id}"]`);
      if (pieceEl) pieceEl.classList.remove('dragging');

      if (dragFrom) {
        const dx = t.clientX - dragFrom.startX;
        const dy = t.clientY - dragFrom.startY;
        if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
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

  function highlightSelection() {
    document.querySelectorAll('.piece').forEach((el) => {
      const id = Number(el.dataset.id);
      el.style.opacity = selectedId === null || id === selectedId ? '1' : '0.55';
      el.style.transform = selectedId === id ? 'scale(1.05)' : '';
      el.style.boxShadow = selectedId === id ? '0 0 0 4px var(--primary)' : '';
    });
  }

  /* ---------------------------------------------------------------- controls */
  function resetPuzzle() {
    if (isAnimating) return;
    pieces = shuffle(buildPieces());
    pieces.forEach((p, i) => { p.slotIndex = i; });
    // ensure not already solved (astronomically unlikely, but guard)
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
    render();
  }

  function hint() {
    if (isAnimating) return;
    // flash the first unlocked piece's home slot
    const target = pieces.find((p) => !p.locked);
    if (!target) return;
    const slotEls = board.querySelectorAll('.piece-slot');
    const homeEl = slotEls[target.homeIndex];
    homeEl.style.boxShadow = `0 0 0 3px var(--accent)`;
    homeEl.style.transform = 'scale(1.08)';
    setTimeout(() => {
      homeEl.style.boxShadow = '';
      homeEl.style.transform = '';
    }, 700);
  }

  /* ---------------------------------------------------------------- completion */
  function showCompletion() {
    const confetti = document.getElementById('confetti');
    burstConfetti(confetti);
    completeCard.classList.add('visible');
    updateProgress();
  }

  function burstConfetti(container) {
    if (!container) return;
    const colors = ['#d94382', '#f4cb76', '#cceaf6', '#f7dfe8', '#fffdf7'];
    const count = 40;
    container.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const p = document.createElement('div');
      p.className = 'confetti-piece';
      const color = colors[Math.floor(Math.random() * colors.length)];
      p.style.background = color;
      p.style.left = Math.random() * 100 + 'vw';
      p.style.setProperty('--tx', (Math.random() - 0.5) * 140 + 'vw');
      p.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      p.style.animationDuration = (1.4 + Math.random() * 1.2) + 's';
      p.style.animationDelay = (Math.random() * 0.5) + 's';
      container.appendChild(p);
    }
    setTimeout(() => { container.innerHTML = ''; }, 3000);
  }

  function clearConfetti() {
    const confetti = document.getElementById('confetti');
    if (confetti) confetti.innerHTML = '';
  }

  btnReset.addEventListener('click', resetPuzzle);
  btnHint.addEventListener('click', hint);
  btnSurprise.addEventListener('click', () => {
    // open the original birthday website (same directory, relative path)
    window.location.href = 'birthday.html';
  });

  /* ---------------------------------------------------------------- stage transition */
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
    }, 500);
  }

  if (btnPlay) {
    btnPlay.addEventListener('click', () => {
      enterPuzzle();
    });
  }

  /* ---------------------------------------------------------------- init */
  function init() {
    // brief full-image preview, then hide it
    previewImg.src = OLAF_IMG;
    previewImg.alt = 'Pratinjau utuh Olaf';
    setTimeout(() => {
      previewImg.classList.add('hidden');
    }, 2200);

    pieces = shuffle(buildPieces());
    // randomize which slot each piece occupies (slotIndex), while homeIndex
    // stays fixed so we can detect correct placement
    pieces.forEach((p, i) => { p.slotIndex = i; });
    if (pieces.every((p) => p.slotIndex === p.homeIndex)) {
      pieces = shuffle(pieces);
      pieces.forEach((p, i) => { p.slotIndex = i; });
    }
    render();
    // lock any pieces that landed in their correct slot from the start
    checkLocks();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
