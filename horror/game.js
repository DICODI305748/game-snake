(() => {
  "use strict";

  // ---------- Setup ----------
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const TILE = 40, COLS = 20, ROWS = 15;
  const W = COLS * TILE, H = ROWS * TILE;

  // ---------- Map: 0 = floor, 1 = wall ----------
  const grid = [];
  for (let y = 0; y < ROWS; y++) {
    grid[y] = [];
    for (let x = 0; x < COLS; x++) {
      grid[y][x] = (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) ? 1 : 0;
    }
  }
  // Interior wall segments [tileX, tileY, w, h] — forms rooms with doorways (gaps).
  const wallRects = [
    [5, 2, 1, 4], [5, 5, 4, 1],
    [9, 1, 1, 4],
    [12, 3, 1, 5], [13, 3, 4, 1],
    [6, 8, 7, 1], [6, 9, 1, 3],
    [3, 10, 3, 1],
    [12, 10, 1, 4], [13, 11, 4, 1],
    [9, 11, 1, 3],
  ];
  for (const [rx, ry, rw, rh] of wallRects)
    for (let y = ry; y < ry + rh; y++)
      for (let x = rx; x < rx + rw; x++)
        if (grid[y] && grid[y][x] !== undefined) grid[y][x] = 1;

  const isWall = (tx, ty) =>
    tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS || grid[ty][tx] === 1;
  const cx = (tx) => tx * TILE + TILE / 2;
  const cy = (ty) => ty * TILE + TILE / 2;

  // Circle vs wall-tiles collision.
  function collides(x, y, r) {
    const minX = Math.floor((x - r) / TILE), maxX = Math.floor((x + r) / TILE);
    const minY = Math.floor((y - r) / TILE), maxY = Math.floor((y + r) / TILE);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (!isWall(tx, ty)) continue;
        const nx = Math.max(tx * TILE, Math.min(x, tx * TILE + TILE));
        const ny = Math.max(ty * TILE, Math.min(y, ty * TILE + TILE));
        if ((x - nx) ** 2 + (y - ny) ** 2 < r * r) return true;
      }
    }
    return false;
  }

  // Move with axis separation (slide along walls).
  function moveEntity(e, dx, dy) {
    if (dx && !collides(e.x + dx, e.y, e.r)) e.x += dx;
    if (dy && !collides(e.x, e.y + dy, e.r)) e.y += dy;
  }

  // ---------- Entities & state ----------
  const player = { x: cx(1), y: cy(7), r: 14, speed: 155, dir: { x: 1, y: 0 }, invuln: 0 };
  const monster = { x: cx(10), y: cy(2), r: 17, speed: 118, stun: 0 };
  const spawn = { px: cx(1), py: cy(7), mx: cx(10), my: cy(2) };

  let state = "menu"; // menu | playing | gameover | win
  let lives, keysGot, hasGun, ammo, safeOpened, noteRead, codeOpen;
  const SAFE_CODE = "1379";

  let items = [];
  function buildItems() {
    items = [
      { type: "key", x: cx(2), y: cy(2), got: false },
      { type: "key", x: cx(17), y: cy(13), got: false },
      { type: "gun", x: cx(17), y: cy(2), got: false },
      { type: "note", x: cx(10), y: cy(7), got: false },
      { type: "safe", x: cx(2), y: cy(13), got: false }, // got = opened
    ];
  }

  const exit = { tx: 18, ty: 1, x: cx(18), y: cy(1) };

  let bullets = [];
  let message = "", messageTimer = 0;
  let tauntTimer = 0, tauntIdx = 0;
  const TAUNTS = [
    "ти маєш бути в скелетон сіті!",
    "ти маєш бути в скелетон сіті!",
    "не тікай... повертайся...",
    "ти маєш бути в скелетон сіті!",
    "я бачу тебе...",
  ];

  function setMessage(txt, t = 2.4) { message = txt; messageTimer = t; }

  function resetGame() {
    lives = 5; keysGot = 0; hasGun = false; ammo = 0;
    safeOpened = false; noteRead = false; codeOpen = false;
    bullets = []; buildItems();
    respawn();
    setMessage("Знайди 3 ключі та втечи!", 3);
  }

  function respawn() {
    player.x = spawn.px; player.y = spawn.py; player.invuln = 2;
    monster.x = spawn.mx; monster.y = spawn.my; monster.stun = 0;
  }

  // ---------- Monster sprite (optional image) ----------
  const monImg = new Image();
  let monReady = false;
  monImg.onload = () => { monReady = true; };
  monImg.src = "monster.png"; // drop your own monster.png here; fallback drawn otherwise

  // ---------- Input ----------
  const keys = {};
  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) e.preventDefault();
    keys[k] = true;
    if (state === "playing" && !codeOpen) {
      if (k === "e") tryInteract();
      if (k === " ") shoot();
    }
  });
  window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });

  // ---------- Overlays ----------
  const $ = (id) => document.getElementById(id);
  const menu = $("menu"), endOverlay = $("endOverlay"), safeOverlay = $("safeOverlay");

  $("startBtn").onclick = startGame;
  $("restartBtn").onclick = startGame;
  function startGame() {
    resetGame();
    menu.classList.add("hidden");
    endOverlay.classList.add("hidden");
    state = "playing";
  }

  $("codeSubmit").onclick = submitCode;
  $("codeCancel").onclick = closeSafe;
  $("codeInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitCode();
    e.stopPropagation();
  });
  function openSafe() {
    codeOpen = true;
    $("codeErr").textContent = "";
    $("codeInput").value = "";
    safeOverlay.classList.remove("hidden");
    setTimeout(() => $("codeInput").focus(), 30);
  }
  function closeSafe() { codeOpen = false; safeOverlay.classList.add("hidden"); }
  function submitCode() {
    if ($("codeInput").value.trim() === SAFE_CODE) {
      safeOpened = true;
      const safe = items.find((i) => i.type === "safe");
      if (safe) safe.got = true;
      keysGot++;
      ammo += 3;
      closeSafe();
      setMessage("Сейф відкрито! +1 ключ, +3 патрони", 3);
    } else {
      $("codeErr").textContent = "Невірний код!";
    }
  }

  // ---------- Interactions ----------
  function near(o, dist = 46) {
    return Math.hypot(player.x - o.x, player.y - o.y) < dist;
  }
  function tryInteract() {
    const safe = items.find((i) => i.type === "safe");
    if (safe && !safe.got && near(safe)) {
      if (!noteRead) setMessage("Сейф замкнено. Потрібен код...", 2.2);
      openSafe();
      return;
    }
    if (near(exit, 42)) {
      if (keysGot >= 3) { state = "win"; showEnd(true); }
      else setMessage(`Вихід замкнено. Ключів: ${keysGot}/3`, 2.4);
    }
  }

  function shoot() {
    if (!hasGun) { setMessage("У тебе немає пушки", 1.6); return; }
    if (ammo <= 0) { setMessage("Немає патронів!", 1.6); return; }
    ammo--;
    const d = player.dir;
    bullets.push({ x: player.x, y: player.y, vx: d.x * 460, vy: d.y * 460, r: 4, life: 1.4 });
  }

  // ---------- Update ----------
  function update(dt) {
    if (state !== "playing" || codeOpen) return;

    // Player movement
    let mx = 0, my = 0;
    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;
    if (mx || my) {
      const len = Math.hypot(mx, my);
      mx /= len; my /= len;
      player.dir = { x: mx, y: my };
      moveEntity(player, mx * player.speed * dt, my * player.speed * dt);
    }
    if (player.invuln > 0) player.invuln -= dt;

    // Item pickups (auto)
    for (const it of items) {
      if (it.got) continue;
      if (it.type === "safe") continue;
      if (near(it, 26)) {
        it.got = true;
        if (it.type === "key") { keysGot++; setMessage(`Ключ знайдено! ${keysGot}/3`, 2.2); }
        else if (it.type === "gun") { hasGun = true; ammo += 6; setMessage("Пушка! +6 патронів (Пробіл — стріляти)", 3); }
        else if (it.type === "note") { noteRead = true; setMessage(`Записка: «Код сейфа — ${SAFE_CODE}»`, 4); }
      }
    }

    // Monster AI
    if (monster.stun > 0) {
      monster.stun -= dt;
    } else {
      let dx = player.x - monster.x, dy = player.y - monster.y;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d; dy /= d;
      const step = monster.speed * dt;
      const before = { x: monster.x, y: monster.y };
      moveEntity(monster, dx * step, dy * step);
      // If stuck, nudge along a perpendicular axis to slip past a corner.
      if (Math.hypot(monster.x - before.x, monster.y - before.y) < step * 0.3) {
        moveEntity(monster, -dy * step, dx * step);
      }
    }

    // Monster catches player
    if (player.invuln <= 0 && monster.stun <= 0 &&
        Math.hypot(player.x - monster.x, player.y - monster.y) < player.r + monster.r) {
      lives--;
      if (lives <= 0) { state = "gameover"; showEnd(false); }
      else { setMessage("Воно тебе схопило! Життів: " + lives, 2.4); respawn(); }
    }

    // Bullets
    for (const b of bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (collides(b.x, b.y, b.r)) b.life = 0;
      if (b.life > 0 && monster.stun <= 0 &&
          Math.hypot(b.x - monster.x, b.y - monster.y) < monster.r + b.r) {
        monster.stun = 2.6;
        b.life = 0;
        setMessage("Влучив! Воно оглушене!", 1.8);
      }
    }
    bullets = bullets.filter((b) => b.life > 0);

    // Timers
    if (messageTimer > 0) messageTimer -= dt;
    tauntTimer -= dt;
    if (tauntTimer <= 0) { tauntTimer = 2.6; tauntIdx = (tauntIdx + 1) % TAUNTS.length; }
  }

  function showEnd(won) {
    $("endTitle").textContent = won ? "ТИ ВТІК! 🩸" : "КІНЕЦЬ ГРИ";
    $("endText").textContent = won
      ? "Ти вибрався зі скелетон сіті... поки що."
      : "Воно дісталося до тебе. Спробуй ще раз.";
    $("endTitle").style.color = won ? "#4ade80" : "#ef4444";
    endOverlay.classList.remove("hidden");
  }

  // ---------- Render ----------
  function draw() {
    // Floor
    ctx.fillStyle = "#0b0d14";
    ctx.fillRect(0, 0, W, H);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x] === 1) {
          ctx.fillStyle = "#2a1c14";
          ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
          ctx.fillStyle = "#3a281c";
          ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
        } else {
          ctx.strokeStyle = "rgba(255,255,255,0.03)";
          ctx.strokeRect(x * TILE, y * TILE, TILE, TILE);
        }
      }
    }

    if (state === "menu") return;

    // Exit
    const exitGlow = keysGot >= 3;
    ctx.fillStyle = exitGlow ? "#16a34a" : "#7f1d1d";
    ctx.fillRect(exit.tx * TILE + 4, exit.ty * TILE + 4, TILE - 8, TILE - 8);
    ctx.fillStyle = "#fff";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(exitGlow ? "ВИХІД" : "🔒", exit.x, exit.y + 3);

    // Items
    for (const it of items) {
      if (it.got && it.type !== "safe") continue;
      if (it.type === "key") drawIcon(it.x, it.y, "#fbbf24", "🔑");
      else if (it.type === "gun") drawIcon(it.x, it.y, "#9ca3af", "🔫");
      else if (it.type === "note") drawIcon(it.x, it.y, "#e5e7eb", "📜");
      else if (it.type === "safe") {
        ctx.fillStyle = it.got ? "#374151" : "#4b5563";
        ctx.fillRect(it.x - 16, it.y - 16, 32, 32);
        ctx.fillStyle = it.got ? "#16a34a" : "#1f2937";
        ctx.fillRect(it.x - 11, it.y - 11, 22, 22);
        ctx.fillStyle = "#fff"; ctx.font = "14px sans-serif";
        ctx.fillText(it.got ? "✓" : "🔒", it.x, it.y + 5);
      }
    }

    // Bullets
    ctx.fillStyle = "#fde047";
    for (const b of bullets) {
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    }

    // Player
    const blink = player.invuln > 0 && Math.floor(player.invuln * 10) % 2 === 0;
    if (!blink) {
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0c4a6e";
      ctx.beginPath();
      ctx.arc(player.x + player.dir.x * 6, player.y + player.dir.y * 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Monster
    drawMonster();

    // Taunt above monster
    ctx.font = "bold 13px sans-serif";
    ctx.fillStyle = monster.stun > 0 ? "#60a5fa" : "#f87171";
    ctx.textAlign = "center";
    const taunt = monster.stun > 0 ? "...оглушене..." : TAUNTS[tauntIdx];
    ctx.fillText(taunt, monster.x, monster.y - 26);

    drawHUD();
  }

  function drawIcon(x, y, color, emoji) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = "16px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(emoji, x, y + 6);
  }

  function drawMonster() {
    const m = monster;
    if (m.stun > 0 && Math.floor(m.stun * 10) % 2 === 0) ctx.globalAlpha = 0.5;
    if (monReady) {
      const s = m.r * 2.2;
      ctx.save();
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 4, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(monImg, m.x - s / 2, m.y - s / 2, s, s);
      ctx.restore();
      ctx.strokeStyle = "#7f1d1d"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 3, 0, Math.PI * 2); ctx.stroke();
    } else {
      // Fallback creature: dark head with angry red eyes
      ctx.fillStyle = "#1a1410";
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0a0806";
      ctx.beginPath(); ctx.arc(m.x, m.y - m.r * 0.7, m.r * 0.9, Math.PI, 0); ctx.fill();
      ctx.fillStyle = "#ef4444";
      ctx.beginPath(); ctx.arc(m.x - 6, m.y - 2, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(m.x + 6, m.y - 2, 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#3a3a3a"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(m.x - 6, m.y + 7);
      ctx.lineTo(m.x, m.y + 4); ctx.lineTo(m.x + 6, m.y + 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawHUD() {
    ctx.fillStyle = "rgba(5,6,10,0.7)";
    ctx.fillRect(0, 0, W, 30);
    ctx.textAlign = "left";
    ctx.font = "bold 16px sans-serif";

    // Lives as hearts
    let hx = 12;
    ctx.fillText("Життя:", hx, 21); hx += 58;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < lives ? "#ef4444" : "#3a3a3a";
      ctx.fillText("♥", hx + i * 18, 22);
    }

    ctx.fillStyle = "#fbbf24";
    ctx.fillText(`Ключі ${keysGot}/3`, 250, 21);
    ctx.fillStyle = hasGun ? "#e5e7eb" : "#4b5563";
    ctx.fillText(`Патрони ${hasGun ? ammo : "—"}`, 360, 21);

    // Transient message
    if (messageTimer > 0) {
      ctx.textAlign = "center";
      ctx.font = "bold 17px sans-serif";
      ctx.fillStyle = "#fde047";
      ctx.fillText(message, W / 2, H - 18);
    }
  }

  // ---------- Loop ----------
  let last = performance.now();
  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.033) dt = 0.033;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  resetGame();
  state = "menu";
  requestAnimationFrame(frame);
})();
