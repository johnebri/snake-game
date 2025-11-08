/*
  Classic Snake (vanilla JS + Canvas)
  Fixes applied:
    - Correct initial snake ordering so the head doesn't collide immediately.
    - Self-collision check allows moving into tail when it will move (not growing).
*/

(() => {
  // ---------- Config ----------
  const GRID_SIZE = 25;
  const START_LENGTH = 4;
  const BASE_TICK_MS = 120;
  const MIN_TICK_MS = 60;
  const SPEEDUP_EVERY = 5;
  const HS_KEY = "snake-high-score-v1";

  // ---------- Canvas (HiDPI) ----------
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  function setupHiDPI() {
    const dpr = Math.max(1, Math.floor(window.devicePixelRatio || 1));
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  setupHiDPI();
  window.addEventListener("resize", setupHiDPI);

  const CELL = Math.floor((canvas.clientWidth || 500) / GRID_SIZE);

  // ---------- UI ----------
  const scoreEl = document.getElementById("score");
  const highScoreEl = document.getElementById("high-score");
  const pauseBtn = document.getElementById("pause-btn");
  const restartBtn = document.getElementById("restart-btn");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlaySubtitle = document.getElementById("overlay-subtitle");
  const overlayRestart = document.getElementById("overlay-restart");

  // ---------- State ----------
  let snake = [];
  let dir = { x: 1, y: 0 };
  let nextDir = { x: 1, y: 0 };
  let food = { x: 0, y: 0 };
  let score = 0;
  let highScore = parseInt(localStorage.getItem(HS_KEY) || "0", 10);
  let tickMs = BASE_TICK_MS;
  let eaten = 0;
  let running = true;
  let gameOver = false;

  let lastTime = 0;
  let accumulator = 0;

  function initGame() {
    snake = [];
    const mid = Math.floor(GRID_SIZE / 2);

    // Build snake so head (index 0) is rightmost segment moving right.
    // Previous version reversed this and caused instant self-collision.
    for (let i = 0; i < START_LENGTH; i++) {
      snake.push({ x: mid - i, y: mid });
    }

    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    score = 0;
    eaten = 0;
    tickMs = BASE_TICK_MS;
    running = true;
    gameOver = false;
    hideOverlay();
    scoreEl.textContent = "0";
    highScoreEl.textContent = String(highScore);
    food = randomEmptyCell();
  }

  function randomEmptyCell() {
    const occupied = new Set(snake.map(c => `${c.x},${c.y}`));
    let x, y, tries = 0;
    do {
      x = Math.floor(Math.random() * GRID_SIZE);
      y = Math.floor(Math.random() * GRID_SIZE);
      tries++;
      if (tries > 10000) break;
    } while (occupied.has(`${x},${y}`));
    return { x, y };
  }

  function update() {
    // Apply queued turn if valid (no direct reversal)
    dir = validateTurn(dir, nextDir) ? nextDir : dir;

    const head = snake[0];
    const nx = head.x + dir.x;
    const ny = head.y + dir.y;

    // Wall collision
    if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) {
      return endGame();
    }

    const willGrow = nx === food.x && ny === food.y;

    // Self collision:
    // Allow moving into current tail when not growing (tail will pop).
    const lastIndexToCheck = willGrow ? snake.length : snake.length - 1;
    for (let i = 0; i < lastIndexToCheck; i++) {
      const s = snake[i];
      if (s.x === nx && s.y === ny) return endGame();
    }

    // Move head
    snake.unshift({ x: nx, y: ny });

    if (willGrow) {
      score++;
      eaten++;
      scoreEl.textContent = String(score);

      if (score > highScore) {
        highScore = score;
        localStorage.setItem(HS_KEY, String(highScore));
        highScoreEl.textContent = String(highScore);
      }

      if (eaten % SPEEDUP_EVERY === 0) {
        tickMs = Math.max(MIN_TICK_MS, tickMs - 8);
      }

      food = randomEmptyCell();
    } else {
      snake.pop(); // tail moves
    }
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);

    // Subtle grid
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL + 0.5, 0);
      ctx.lineTo(i * CELL + 0.5, GRID_SIZE * CELL);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i * CELL + 0.5);
      ctx.lineTo(GRID_SIZE * CELL, i * CELL + 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // Food
    drawRoundedCell(food.x, food.y, "#ef4444", 6);
    drawDot(food.x, food.y, "#ffffffaa", 0.25);

    // Snake
    for (let i = 0; i < snake.length; i++) {
      const seg = snake[i];
      const isHead = i === 0;
      const color = isHead ? "#22c55e" : "#16a34a";
      const radius = isHead ? 8 : 6;
      drawRoundedCell(seg.x, seg.y, color, radius);
      if (isHead) drawEye(seg.x, seg.y, dir);
    }
  }

  function drawRoundedCell(x, y, color, radius = 6) {
    const px = x * CELL;
    const py = y * CELL;
    const w = CELL;
    const h = CELL;
    ctx.fillStyle = color;
    const r = Math.min(radius, CELL / 2 - 1);
    roundRect(ctx, px + 1, py + 1, w - 2, h - 2, r);
    ctx.fill();
  }

  function drawDot(x, y, color, scale = 0.3) {
    const cx = x * CELL + CELL * 0.35;
    const cy = y * CELL + CELL * 0.35;
    const r = Math.max(2, CELL * 0.12 * scale);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEye(x, y, d) {
    const baseX = x * CELL + CELL / 2;
    const baseY = y * CELL + CELL / 2;
    const offset = Math.min(5, CELL * 0.18);
    const eyeR = Math.max(2, CELL * 0.08);
    const dx = d.x;
    const dy = d.y;

    const ex1 = baseX + (dx === 0 ? -offset : dx * offset);
    const ey1 = baseY + (dy === 0 ? -offset : dy * offset);
    const ex2 = baseX + (dx === 0 ? offset : dx * offset);
    const ey2 = baseY + (dy === 0 ? offset : dy * offset);

    ctx.fillStyle = "#0b1220";
    ctx.beginPath(); ctx.arc(ex1, ey1, eyeR, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ex2, ey2, eyeR, 0, Math.PI * 2); ctx.fill();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function validateTurn(current, next) {
    return !(current.x + next.x === 0 && current.y + next.y === 0);
  }

  function endGame() {
    gameOver = true;
    running = false;
    showOverlay("Game Over", "Press Enter to restart");
  }

  // ---------- Input ----------
  function onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(e.key)) {
      e.preventDefault();
    }
    if (k === "arrowup" || k === "w") nextDir = { x: 0, y: -1 };
    else if (k === "arrowdown" || k === "s") nextDir = { x: 0, y: 1 };
    else if (k === "arrowleft" || k === "a") nextDir = { x: -1, y: 0 };
    else if (k === "arrowright" || k === "d") nextDir = { x: 1, y: 0 };
    else if (k === " ") togglePause();
    else if (k === "enter" && gameOver) initGame();
  }

  document.addEventListener("keydown", onKeyDown);
  pauseBtn.addEventListener("click", togglePause);
  restartBtn.addEventListener("click", () => initGame());
  overlayRestart.addEventListener("click", () => initGame());

  function togglePause() {
    if (gameOver) return;
    running = !running;
    if (!running) showOverlay("Paused", "Press Space to resume");
    else hideOverlay();
  }

  function showOverlay(title, subtitle) {
    overlayTitle.textContent = title;
    overlaySubtitle.textContent = subtitle;
    overlay.classList.remove("hidden");
  }
  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  // ---------- Loop ----------
  function loop(ts) {
    const delta = ts - lastTime;
    lastTime = ts;

    if (running && !gameOver) {
      accumulator += delta;
      while (accumulator >= tickMs) {
        update();
        accumulator -= tickMs;
      }
      draw();
    } else {
      draw();
    }
    requestAnimationFrame(loop);
  }

  // ---------- Start ----------
  initGame();
  requestAnimationFrame(t => {
    lastTime = t;
    requestAnimationFrame(loop);
  });
})();