(() => {
  // Board jumps: key = start square, value = end square.
  const LADDERS = { 4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92 };
  const SNAKES = { 27: 5, 40: 3, 43: 18, 54: 31, 66: 45, 76: 58, 89: 53, 95: 75, 99: 41 };
  const COLORS = ["#e74c3c", "#2e86de", "#f1c40f", "#8e44ad"];
  const NAMES = ["Red", "Blue", "Yellow", "Purple"];
  const STEP_MS = 180;

  const $ = (id) => document.getElementById(id);
  const boardEl = $("board"), overlay = $("overlay"), tokensEl = $("tokens");
  const rollBtn = $("roll"), dieEl = $("die"), turnEl = $("turn");
  const playersEl = $("players"), logEl = $("log");

  let players = [], current = 0, busy = false, over = false;

  // Square number (1-100) -> centre point as % of board (boustrophedon layout).
  function coords(n) {
    const i = n - 1;
    const row = Math.floor(i / 10);              // 0 = bottom row
    const colInRow = i % 10;
    const col = row % 2 === 0 ? colInRow : 9 - colInRow;
    return { x: col * 10 + 5, y: (9 - row) * 10 + 5 };
  }

  function buildBoard() {
    boardEl.innerHTML = "";
    for (let r = 9; r >= 0; r--) {
      for (let c = 0; c < 10; c++) {
        const n = r * 10 + (r % 2 === 0 ? c : 9 - c) + 1;
        const cell = document.createElement("div");
        cell.className = "cell" + ((r + c) % 2 ? " alt" : "") + (n === 100 ? " goal" : "");
        cell.textContent = n;
        boardEl.appendChild(cell);
      }
    }
    drawJumps();
  }

  function drawJumps() {
    const ns = "http://www.w3.org/2000/svg";
    overlay.innerHTML = "";
    const css = getComputedStyle(document.documentElement);
    const ladderColor = css.getPropertyValue("--ladder").trim();
    const snakeColor = css.getPropertyValue("--snake").trim();

    for (const [from, to] of Object.entries(LADDERS)) {
      const a = coords(+from), b = coords(to);
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      const ox = (-dy / len) * 1.6, oy = (dx / len) * 1.6;
      const g = document.createElementNS(ns, "g");
      g.setAttribute("stroke", ladderColor);
      g.setAttribute("stroke-width", "0.7");
      g.setAttribute("stroke-linecap", "round");
      for (const s of [1, -1]) {
        const l = document.createElementNS(ns, "line");
        l.setAttribute("x1", a.x + ox * s); l.setAttribute("y1", a.y + oy * s);
        l.setAttribute("x2", b.x + ox * s); l.setAttribute("y2", b.y + oy * s);
        g.appendChild(l);
      }
      const rungs = Math.max(2, Math.floor(len / 4));
      for (let k = 1; k < rungs; k++) {
        const t = k / rungs, x = a.x + dx * t, y = a.y + dy * t;
        const l = document.createElementNS(ns, "line");
        l.setAttribute("x1", x + ox); l.setAttribute("y1", y + oy);
        l.setAttribute("x2", x - ox); l.setAttribute("y2", y - oy);
        l.setAttribute("stroke-width", "0.5");
        g.appendChild(l);
      }
      overlay.appendChild(g);
    }

    for (const [from, to] of Object.entries(SNAKES)) {
      const a = coords(+from), b = coords(to);
      const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      const nx = -dy / len, ny = dx / len, wig = Math.min(6, len / 5);
      const c1 = { x: a.x + dx / 3 + nx * wig, y: a.y + dy / 3 + ny * wig };
      const c2 = { x: a.x + (2 * dx) / 3 - nx * wig, y: a.y + (2 * dy) / 3 - ny * wig };
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", `M${a.x},${a.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${b.x},${b.y}`);
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", snakeColor);
      path.setAttribute("stroke-width", "1.4");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("opacity", "0.85");
      overlay.appendChild(path);
      const head = document.createElementNS(ns, "ellipse");
      head.setAttribute("cx", a.x); head.setAttribute("cy", a.y);
      head.setAttribute("rx", "1.6"); head.setAttribute("ry", "1.6");
      head.setAttribute("fill", snakeColor);
      overlay.appendChild(head);
    }
    // SVG uses non-uniform scaling; ellipses stay round because board is square.
  }

  function placeTokens() {
    tokensEl.innerHTML = "";
    const byPos = {};
    players.forEach((p, i) => (byPos[p.pos] ||= []).push(i));
    players.forEach((p, i) => {
      const t = document.createElement("div");
      t.className = "token";
      t.style.background = p.color;
      const stack = byPos[p.pos], k = stack.indexOf(i), spread = stack.length > 1 ? 1.8 : 0;
      if (p.pos === 0) {
        t.style.left = `${-3 + 0}%`;
        t.style.display = "none";
      } else {
        const c = coords(p.pos);
        t.style.left = `${c.x + (k % 2 ? spread : -spread)}%`;
        t.style.top = `${c.y + (k < 2 ? -spread : spread)}%`;
      }
      t.title = p.name;
      tokensEl.appendChild(t);
    });
  }

  function renderPanel() {
    const p = players[current];
    turnEl.innerHTML = over ? "Game over" :
      `<span class="dot" style="background:${p.color}"></span>${p.name}'s turn${p.cpu ? " (computer)" : ""}`;
    playersEl.innerHTML = players.map((q, i) =>
      `<li class="${i === current && !over ? "active" : ""}"><span class="dot" style="background:${q.color}"></span>${q.name}${q.cpu ? " 🤖" : ""}<span class="pos">${q.pos === 0 ? "start" : "square " + q.pos}</span></li>`
    ).join("");
    rollBtn.disabled = busy || over || p.cpu;
  }

  function log(msg) {
    const li = document.createElement("li");
    li.textContent = msg;
    logEl.prepend(li);
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function takeTurn() {
    if (busy || over) return;
    busy = true;
    renderPanel();
    const p = players[current];

    dieEl.classList.add("rolling");
    for (let i = 0; i < 6; i++) { dieEl.textContent = 1 + Math.floor(Math.random() * 6); await sleep(60); }
    const roll = 1 + Math.floor(Math.random() * 6);
    dieEl.textContent = roll;
    dieEl.classList.remove("rolling");

    if (p.pos + roll > 100) {
      log(`${p.name} rolled ${roll} — needs exactly ${100 - p.pos}, stays on ${p.pos}.`);
    } else {
      for (let s = 0; s < roll; s++) { p.pos++; placeTokens(); renderPanel(); await sleep(STEP_MS); }
      let msg = `${p.name} rolled ${roll} → ${p.pos}`;
      if (LADDERS[p.pos]) {
        await sleep(150); p.pos = LADDERS[p.pos]; msg += `, climbed a ladder to ${p.pos} 🪜`;
      } else if (SNAKES[p.pos]) {
        await sleep(150); p.pos = SNAKES[p.pos]; msg += `, bitten by a snake down to ${p.pos} 🐍`;
      }
      placeTokens();
      log(msg + ".");
    }

    if (p.pos === 100) {
      over = true;
      busy = false;
      renderPanel();
      $("winnerText").textContent = `🎉 ${p.name} wins!`;
      $("winner").classList.remove("hidden");
      return;
    }

    if (roll !== 6) current = (current + 1) % players.length;
    else log(`${p.name} rolled a 6 and goes again.`);
    busy = false;
    renderPanel();
    maybeCpu();
  }

  function maybeCpu() {
    if (!over && players[current].cpu) setTimeout(takeTurn, 600);
  }

  function newGame() {
    const count = +$("playerCount").value, cpu = $("vsCpu").checked;
    players = Array.from({ length: count }, (_, i) => ({
      name: NAMES[i], color: COLORS[i], pos: 0, cpu: cpu && i > 0,
    }));
    current = 0; over = false; busy = false;
    logEl.innerHTML = "";
    dieEl.textContent = "🎲";
    $("winner").classList.add("hidden");
    log("New game. Roll exactly onto 100 to win; a 6 gives another turn.");
    placeTokens();
    renderPanel();
  }

  rollBtn.addEventListener("click", takeTurn);
  $("newGame").addEventListener("click", newGame);
  $("playAgain").addEventListener("click", newGame);
  document.addEventListener("keydown", (e) => {
    if ((e.code === "Space" || e.code === "Enter") && !rollBtn.disabled && e.target.tagName !== "BUTTON") {
      e.preventDefault(); takeTurn();
    }
  });
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", drawJumps);

  buildBoard();
  newGame();
})();
