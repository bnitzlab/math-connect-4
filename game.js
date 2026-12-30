const N = 10;
const get = id => document.getElementById(id);
const board = get("board");
const field = get("field");
const cells = get("cells");
const pieces = get("pieces");
const bars = get("bars");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const dropHint = get("hint").innerHTML;

// A horizontal line y separates rows y-1 and y. Vertical lines work the same way.
const emptyLines = () => Array.from({ length: N + 1 }, () => Array(N).fill(false));
let walls = { h: emptyLines(), v: emptyLines() };
let tokens = [];
let turns = 0;
let drawing = false;
let stroke = null;

get("slots").innerHTML = "<i></i>".repeat(N);
get("tray").innerHTML = '<span><i class="disc"></i></span>'.repeat(N * N);
const spares = get("tray").querySelectorAll(".disc");

for (let i = 0; i < N * N; i++) {
  const cell = document.createElement("button");
  cell.setAttribute("aria-label", `Row ${Math.floor(i / N) + 1}, column ${i % N + 1}`);
  cell.onclick = () => play(i % N, Math.floor(i / N));
  cells.append(cell);
}

function settle(delay = 0) {
  const occupied = new Set();
  // Settle the lowest pieces first so each one supports the next.
  tokens.sort((a, b) => b.y - a.y);
  for (const token of tokens) {
    const { x, y, node } = token;
    while (token.y + 1 < N && !walls.h[token.y + 1][x] &&
           !occupied.has((token.y + 1) * N + x)) {
      token.y++;
    }
    occupied.add(token.y * N + x);
    node.style.left = x * 10 + "%";
    node.style.top = token.y * 10 + "%";
    const distance = token.y - y;
    if (distance && !reducedMotion.matches) {
      node.animate([{ transform: `translateY(${-100 * distance}%)` }, { transform: "none" }], {
        delay, duration: 130 * Math.sqrt(distance), easing: "cubic-bezier(.4,0,.88,.64)", fill: "backwards"
      });
    }
  }
  const remaining = N * N - tokens.length;
  get("count").textContent = remaining;
  spares.forEach((disc, i) => disc.hidden = i >= remaining);
  Array.from(cells.children).forEach((cell, i) => cell.setAttribute("aria-pressed", occupied.has(i)));
}

function play(x, y) {
  if (drawing || board.getAnimations().length) return;
  const index = tokens.findIndex(t => t.x === x && t.y === y);
  if (index !== -1) {
    tokens.splice(index, 1)[0].node.remove();
  } else {
    if (tokens.some(t => t.x === x && t.y === 0)) return;
    const node = document.createElement("div");
    node.className = "piece";
    node.innerHTML = '<i class="disc"></i>';
    pieces.append(node);
    tokens.push({ x, y: -1, node });
  }
  settle();
}

function renderBars() {
  bars.replaceChildren();
  const orientation = (turns % 4 + 4) % 4;
  for (const axis of ["h", "v"]) {
    const vertical = axis === "v";
    const preferStart = vertical ? orientation === 0 || orientation === 3 : orientation >= 2;
    for (let line = 1; line < N; line++) {
      const edges = walls[axis][line];
      // Adjacent segments share a single rod and a grip on the frame.
      for (let i = 0; i < N;) {
        if (!edges[i]) { i++; continue; }
        const start = i;
        while (edges[i]) i++;
        const gripStart = start === 0 && (preferStart || i < N);
        const gripEnd = i === N && !gripStart;
        const from = gripStart ? -0.52 : start;
        const to = gripEnd ? N + 0.52 : i;
        const bar = document.createElement("i");
        bar.className = "bar";
        if (vertical) bar.classList.add("vertical");
        if (gripStart || gripEnd) bar.classList.add("grip");
        if (gripStart) bar.classList.add("start");
        bar.style.left = (vertical ? line : from) * 10 + "%";
        bar.style.top = (vertical ? from : line) * 10 - .575 + "%";
        bar.style.width = (to - from) * 10 + "%";
        bars.append(bar);
      }
    }
  }
}

function tilt(dir) {
  if (stroke) return;
  board.getAnimations({ subtree: true }).forEach(animation => animation.finish());
  const clockwise = dir > 0;
  for (const token of tokens) {
    const { x, y } = token;
    token.x = clockwise ? N - 1 - y : y;
    token.y = clockwise ? x : N - 1 - x;
  }
  const next = { h: emptyLines(), v: emptyLines() };
  for (let line = 1; line < N; line++) {
    for (let i = 0; i < N; i++) {
      next.v[clockwise ? N - line : line][clockwise ? i : N - 1 - i] = walls.h[line][i];
      next.h[clockwise ? line : N - line][clockwise ? N - 1 - i : i] = walls.v[line][i];
    }
  }
  walls = next;
  turns += dir;
  renderBars();
  get("slots").style.transform = `rotate(${turns * 90}deg)`;
  const duration = reducedMotion.matches ? 0 : 460;
  if (duration) {
    // Keep the corners inside the play area as the board turns.
    const frames = [90, 67.5, 45, 22.5, 0].map(angle => {
      const a = angle * Math.PI / 180;
      const scale = 1 / (Math.sin(a) + Math.cos(a));
      return { transform: `rotate(${-dir * angle}deg) scale(${scale})` };
    });
    board.animate(frames, { duration, easing: "ease-in-out" });
  }
  settle(duration);
}

function point(event) {
  const rect = field.getBoundingClientRect();
  return [(event.clientX - rect.left) / rect.width * N, (event.clientY - rect.top) / rect.height * N];
}

board.onclick = event => {
  if (drawing || cells.contains(event.target)) return;
  const [x, y] = point(event);
  if (y < 0 && x >= 0 && x < N) play(Math.floor(x), -1);
};

function drawTo(event) {
  const [x, y] = point(event);
  const [x0, y0] = stroke.start;
  const dx = Math.abs(x - x0), dy = Math.abs(y - y0);
  const nearestLine = value => Math.max(1, Math.min(N - 1, Math.round(value)));
  // A tap picks the nearest edge. A drag locks onto the direction of travel.
  if (!stroke.axis && Math.max(dx, dy) > .2) stroke.axis = dx > dy ? "h" : "v";
  const axis = stroke.axis || (Math.abs(x0 - nearestLine(x0)) < Math.abs(y0 - nearestLine(y0)) ? "v" : "h");
  const line = nearestLine(axis === "h" ? y0 : x0);
  const [a, b] = axis === "h" ? [x0, x] : [y0, y];
  const index = value => Math.max(0, Math.min(N - 1, Math.floor(value)));
  const dir = Math.sign(b - a);
  const start = index(a + (stroke.axis ? dir * .12 : 0));
  const end = stroke.axis ? index(b - dir * .12) : start;
  const original = stroke.walls[axis][line];
  walls = { ...stroke.walls, [axis]: stroke.walls[axis].slice() };
  walls[axis][line] = original.slice().fill(!original[start], Math.min(start, end), Math.max(start, end) + 1);
  renderBars();
}

board.onpointerdown = event => {
  if (!drawing || stroke || event.button !== 0 || board.getAnimations().length) return;
  board.setPointerCapture(event.pointerId);
  stroke = { id: event.pointerId, start: point(event), walls };
  drawTo(event);
};
board.onpointermove = event => {
  if (event.pointerId === stroke?.id) drawTo(event);
};
board.onpointerup = event => {
  if (event.pointerId !== stroke?.id) return;
  drawTo(event);
  stroke = null;
  settle();
};
board.onpointercancel = event => {
  if (event.pointerId !== stroke?.id) return;
  walls = stroke.walls;
  stroke = null;
  renderBars();
};

function mode(draw) {
  drawing = draw;
  board.classList.toggle("drawing", draw);
  cells.inert = draw;
  get("drop").setAttribute("aria-pressed", !draw);
  get("draw").setAttribute("aria-pressed", draw);
  get("hint").innerHTML = draw ? "Drag along grid lines to draw.<br>Trace over a fermo to erase it." : dropHint;
}

get("draw").onclick = () => mode(true);
get("drop").onclick = () => mode(false);
get("left").onclick = () => tilt(-1);
get("right").onclick = () => tilt(1);
document.onkeydown = event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (event.key === "ArrowLeft") tilt(-1);
  if (event.key === "ArrowRight") tilt(1);
};
get("reset").onclick = () => {
  board.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  stroke = null;
  turns = 0;
  get("slots").style.transform = "";
  walls = { h: emptyLines(), v: emptyLines() };
  tokens = [];
  pieces.replaceChildren();
  renderBars();
  mode(false);
  settle();
};
