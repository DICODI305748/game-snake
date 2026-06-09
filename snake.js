(() => {
  "use strict";

  const canvas = document.getElementById("board");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const bestEl = document.getElementById("best");
  const overlay = document.getElementById("overlay");
  const messageEl = document.getElementById("message");
  const startBtn = document.getElementById("startBtn");

  const GRID = 20; // cells per row/column
  const CELL = canvas.width / GRID;
  const START_SPEED = 140; // ms per step
  const MIN_SPEED = 60;

  let snake, dir, nextDir, food, score, speed, loopId, running, gameOver;

  let best = Number(localStorage.getItem("snake-best") || 0);
  bestEl.textContent = best;

  function reset() {
    snake = [
      { x: 8, y: 10 },
      { x: 7, y: 10 },
      { x: 6, y: 10 },
    ];
    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    score = 0;
    speed = START_SPEED;
    gameOver = false;
    scoreEl.textContent = score;
    placeFood();
  }

  function placeFood() {
    while (true) {
      const x = Math.floor(Math.random() * GRID);
      const y = Math.floor(Math.random() * GRID);
      if (!snake.some((s) => s.x === x && s.y === y)) {
        food = { x, y };
        return;
      }
    }
  }

  function step() {
    dir = nextDir;
    const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

    // Wall or self collision ends the game.
    if (
      head.x < 0 ||
      head.x >= GRID ||
      head.y < 0 ||
      head.y >= GRID ||
      snake.some((s) => s.x === head.x && s.y === head.y)
    ) {
      return end();
    }

    snake.unshift(head);

    if (head.x === food.x && head.y === food.y) {
      score++;
      scoreEl.textContent = score;
      speed = Math.max(MIN_SPEED, speed - 4);
      placeFood();
      restartLoop();
    } else {
      snake.pop();
    }

    draw();
  }

  function draw() {
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Food
    drawCell(food.x, food.y, "#f87171");

    // Snake
    snake.forEach((seg, i) => {
      drawCell(seg.x, seg.y, i === 0 ? "#4ade80" : "#22c55e");
    });
  }

  function drawCell(x, y, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
  }

  function restartLoop() {
    clearInterval(loopId);
    loopId = setInterval(step, speed);
  }

  function start() {
    reset();
    running = true;
    overlay.classList.add("hidden");
    draw();
    restartLoop();
  }

  function end() {
    clearInterval(loopId);
    running = false;
    gameOver = true;
    if (score > best) {
      best = score;
      localStorage.setItem("snake-best", best);
      bestEl.textContent = best;
    }
    messageEl.textContent = `Game over! Score: ${score}. Press Space to play again.`;
    startBtn.textContent = "Play again";
    overlay.classList.remove("hidden");
  }

  function togglePause() {
    if (!running) return;
    if (loopId) {
      clearInterval(loopId);
      loopId = null;
      messageEl.textContent = "Paused";
      overlay.classList.remove("hidden");
    } else {
      overlay.classList.add("hidden");
      restartLoop();
    }
  }

  function setDirection(x, y) {
    // Prevent 180-degree reversals.
    if (x === -dir.x && y === -dir.y) return;
    nextDir = { x, y };
  }

  const keyMap = {
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
    W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  };

  document.addEventListener("keydown", (e) => {
    if (e.key === " ") {
      e.preventDefault();
      if (!running || gameOver) start();
      else togglePause();
      return;
    }
    const move = keyMap[e.key];
    if (move) {
      e.preventDefault();
      if (running && loopId) setDirection(move[0], move[1]);
    }
  });

  startBtn.addEventListener("click", start);

  // Touch / swipe controls.
  let touchStart = null;
  canvas.addEventListener("touchstart", (e) => {
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  });
  canvas.addEventListener("touchend", (e) => {
    if (!touchStart) return;
    const dx = e.changedTouches[0].clientX - touchStart.x;
    const dy = e.changedTouches[0].clientY - touchStart.y;
    if (Math.abs(dx) > Math.abs(dy)) {
      setDirection(dx > 0 ? 1 : -1, 0);
    } else {
      setDirection(0, dy > 0 ? 1 : -1);
    }
    touchStart = null;
  });

  reset();
  draw();
})();
