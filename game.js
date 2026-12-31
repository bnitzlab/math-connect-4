const N = 12;
const initialSupply = 25;
const get = id => document.getElementById(id);
const board = get("board");
const field = get("field");
const cells = get("cells");
const slots = get("slots");
const columns = Array.from({ length: N }, () => []);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const bars = get("bars");
document.documentElement.style.setProperty("--grid-size", N);
cells.setAttribute("aria-label", `${N} by ${N} board`);

// A horizontal line y separates rows y-1 and y. Vertical lines work the same way.
const emptyLines = () => Array.from({ length: N + 1 }, () => Array(N).fill(false));
let walls = { h: emptyLines(), v: emptyLines() };
let suppressClick = false;
let stroke = null;

const pile = get("pile");
const spares = [];
const plus = get("plus");
const minus = get("minus");

// Space out the top layer without arranging the pile in rows.
function putInPile(disc, from) {
  let best = -1;
  for (let i = 0; i < 4; i++) {
    const x = .02 + Math.random() * .96;
    const y = .02 + Math.random() * .95;
    const space = Math.min(...spares.slice(-20).map(p => (p.x - x) ** 2 + (p.y - y) ** 2));
    if (space > best) {
      best = space;
      disc.x = x;
      disc.y = y;
    }
  }
  disc.style.setProperty("--x", disc.x);
  disc.style.setProperty("--y", disc.y);
  pile.append(disc);
  spares.push(disc);
  if (from) fly(disc, from);
}

function newDisc() {
  const disc = document.createElement("i");
  disc.className = "disc";
  return disc;
}

function takeSpare() {
  const disc = spares.pop();
  disc.getAnimations().forEach(a => a.finish());
  return disc;
}

for (let i = 0; i < initialSupply; i++) putInPile(newDisc());

plus.onclick = () => {
  const disc = newDisc();
  putInPile(disc);
  adjustSpare(disc, false);
  updateReserve();
};
minus.onclick = () => {
  adjustSpare(takeSpare(), true);
  updateReserve();
};

function adjustSpare(disc, removing) {
  if (reducedMotion.matches) {
    if (removing) disc.remove();
    return;
  }
  const animation = disc.animate([
    { opacity: 0, transform: "translateY(-5px) scale(.96)" },
    { opacity: 1, transform: "none" }
  ], { duration: 150, easing: "ease-out", direction: removing ? "reverse" : "normal" });
  if (removing) animation.finished.then(() => disc.remove());
}

// Animate the same disc between its old and new positions. A drop passes
// through the top of its column before accelerating down to the resting cell.
function fly(node, from, rows = 0) {
  if (reducedMotion.matches) return;
  const to = (node.firstElementChild || node).getBoundingClientRect();
  const dx = from.left + from.width / 2 - to.left - to.width / 2;
  const dy = from.top + from.height / 2 - to.top - to.height / 2;
  const entry = rows ? Math.max(-rows * node.getBoundingClientRect().height, 2 - to.top) : 0;
  const controlY = Math.max(Math.min(dy, entry) - 70, 2 - to.top);
  const duration = 300 + 175 * Math.sqrt(rows);
  const frames = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const u = 1 - t;
    const x = dx * u * u;
    const y = dy * u * u + 2 * controlY * u * t + entry * t * t;
    const scale = (from.width / to.width) * u + t + .4 * u * t;
    frames.push({ offset: 300 * t / duration, transform: `translate(${x}px, ${y}px) scale(${scale})` });
  }
  if (rows) {
    frames.at(-1).easing = fallCurve;
    frames.push({ transform: "none" });
  }
  node.classList.add("moving");
  node.animate(frames, { duration }).finished.then(() => node.classList.remove("moving"));
}

const fallCurve = "cubic-bezier(.33,.05,.67,.6)";

for (let x = 0; x < N; x++) {
  const slot = document.createElement("button");
  slot.setAttribute("aria-label", `Drop in column ${x + 1}`);
  slot.onclick = () => drop(x);
  slots.append(slot);
}

// A drag can still generate a click on the piece or slot where it began.
board.addEventListener("click", event => {
  if (suppressClick && event.detail) {
    event.stopPropagation();
  } else if (event.target === cells) {
    const [x] = point(event);
    slots.children[Math.floor(x)]?.click();
  }
}, true);

function drop(x) {
  if (!spares.length) return;
  const disc = takeSpare();
  const from = disc.getBoundingClientRect();
  const node = document.createElement("button");
  node.style.gridColumn = x + 1;
  node.append(disc);
  const piece = { node, y: -1 };
  const column = columns[x];
  column.push(piece);
  cells.append(node);
  node.onclick = () => {
    putInPile(disc, disc.getBoundingClientRect());
    column.splice(column.indexOf(piece), 1);
    node.remove();
    settle(x);
    updateReserve();
  };
  settle(x, from);
  updateReserve();
}

function settle(x, from) {
  // Pieces stay in insertion order, from the bottom of a column to the top.
  let floor = N;
  for (const piece of columns[x]) {
    const { node, y } = piece;
    while (piece.y + 1 < floor && !walls.h[piece.y + 1][x]) piece.y++;
    floor = piece.y;
    if (y === piece.y) continue;

    const distance = piece.y - y;
    node.style.gridRow = piece.y + 1;
    node.setAttribute("aria-label", `Remove piece in row ${piece.y + 1}, column ${x + 1}`);
    if (y === -1) {
      fly(node, from, distance);
    } else if (!reducedMotion.matches) {
      node.getAnimations().forEach(a => a.finish());
      node.animate([{ transform: `translateY(${-100 * distance}%)` }, { transform: "none" }], {
        duration: 175 * Math.sqrt(distance), easing: fallCurve
      });
    }
  }
  slots.children[x].disabled = !spares.length || floor === 0;
}

function updateReserve() {
  minus.disabled = !spares.length;
  columns.forEach((column, x) => {
    slots.children[x].disabled = !spares.length || column.at(-1)?.y === 0;
  });
}

function renderBars() {
  bars.replaceChildren();
  for (const axis of ["h", "v"]) {
    const vertical = axis === "v";
    for (let line = 1; line < N; line++) {
      const edges = walls[axis][line];
      // Adjacent segments share a single rod and a grip on the frame.
      for (let i = 0; i < N;) {
        if (!edges[i]) { i++; continue; }
        const start = i;
        while (edges[i]) i++;
        const gripStart = start === 0 && (vertical || i < N);
        const gripEnd = i === N && !gripStart;
        const from = gripStart ? -0.52 : start;
        const to = gripEnd ? N + 0.52 : i;
        const bar = document.createElement("i");
        bar.className = "bar";
        if (vertical) bar.classList.add("vertical");
        if (gripStart || gripEnd) bar.classList.add("grip");
        if (gripStart) bar.classList.add("start");
        bar.style.left = (vertical ? line : from) * 100 / N + "%";
        bar.style.top = (vertical ? from : line) * 100 / N + "%";
        bar.style.width = (to - from) * 100 / N + "%";
        bars.append(bar);
      }
    }
  }
}

function point(event) {
  const rect = field.getBoundingClientRect();
  return [(event.clientX - rect.left) / rect.width * N, (event.clientY - rect.top) / rect.height * N];
}

function drawTo(event) {
  const [x, y] = point(event);
  const [x0, y0] = stroke.start;
  const dx = Math.abs(x - x0), dy = Math.abs(y - y0);
  const nearestLine = value => Math.max(1, Math.min(N - 1, Math.round(value)));
  // Wait for deliberate movement before choosing a grid line.
  if (!stroke.axis && Math.max(dx, dy) >= stroke.threshold) {
    stroke.axis = dx > dy ? "h" : "v";
  }
  const axis = stroke.axis || (event.type === "pointerup" && stroke.barAxis);
  if (!axis) return;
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
  if (stroke || event.button !== 0 || !event.isPrimary) return;
  suppressClick = false;
  const bar = event.target.closest(".bar");
  // Bars are rebuilt during a drag. Capture on the board so the stroke survives.
  const target = bar ? board : event.target;
  target.setPointerCapture(event.pointerId);
  stroke = {
    id: event.pointerId,
    start: point(event),
    threshold: (event.pointerType === "touch" ? 8 : 5) * N / field.clientWidth,
    barAxis: bar && (bar.classList.contains("vertical") ? "v" : "h"),
    walls
  };
};
board.onpointermove = event => {
  if (event.pointerId === stroke?.id) drawTo(event);
};
board.onpointerup = event => {
  if (event.pointerId !== stroke?.id) return;
  drawTo(event);
  suppressClick = Boolean(stroke.axis || stroke.barAxis);
  stroke = null;
  if (suppressClick) {
    for (let x = 0; x < N; x++) settle(x);
  }
};
board.onpointercancel = event => {
  if (event.pointerId !== stroke?.id) return;
  walls = stroke.walls;
  stroke = null;
  renderBars();
};
