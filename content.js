// === configuration ===
const SIDEBAR_ID = "cgpt-turn-rail";
const DEBOUNCE_MS = 400;

// accent colors
const USER_GREEN = "#19c37d";   // your accent
const GPT_GRAY   = "#9ca3af";   // neutral gray

let railExpanded = false;       // collapsed by default

// === utilities ===
function debounce(fn, delay) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), delay);
  };
}

function findTurnArticles() {
  return Array.from(
    document.querySelectorAll("#thread article[data-turn-id]")
  );
}

function summarizeTurn(article, index) {
  const roleAttr =
    article.dataset.turn ||
    (article.querySelector("[data-message-author-role]")?.dataset
      .messageAuthorRole) ||
    "unknown";

  const role = roleAttr.toLowerCase();

  const textNode =
    article.querySelector(
      ".whitespace-pre-wrap, .markdown, [data-message-author-role]"
    ) || article;

  let text = textNode.innerText || "";
  text = text.replace(/\s+/g, " ").trim();
  if (text.length > 140) text = text.slice(0, 140) + "…";

  return {
    id: article.dataset.turnId || `turn-${index + 1}`,
    role,
    snippet: text || "(empty)"
  };
}

function ensureRail() {
  let el = document.getElementById(SIDEBAR_ID);
  if (el) return el;

  el = document.createElement("div");
  el.id = SIDEBAR_ID;

  Object.assign(el.style, {
    position: "fixed",
    top: "48px",
    right: "0",
    width: "40px",          // slimmer
    bottom: "16px",
    zIndex: "999999",
    display: "flex",
    justifyContent: "flex-end",
    pointerEvents: "none"   // only inner elements clickable
  });

  const inner = document.createElement("div");
  inner.id = SIDEBAR_ID + "-inner";
  Object.assign(inner.style, {
    pointerEvents: "auto",
    width: "32px",
    marginRight: "4px",
    borderLeft: "1px solid rgba(148,163,184,0.5)", // subtle division line
    paddingLeft: "6px",
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "6px",
    opacity: "0.75",
    overflowY: "auto",
    maxHeight: "100%"
  });

  inner.addEventListener("mouseenter", () => {
    inner.style.opacity = "1";
  });
  inner.addEventListener("mouseleave", () => {
    inner.style.opacity = "0.75";
  });

  const list = document.createElement("div");
  list.id = SIDEBAR_ID + "-list";
  Object.assign(list.style, {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "0px"
  });

  inner.appendChild(list);
  el.appendChild(inner);
  document.body.appendChild(el);
  return el;
}
function addDot(list, article, info, index) {
  const isUser =
    info.role === "user" ||
    info.role === "tool";

  const color = isUser ? USER_GREEN : GPT_GRAY;
  const width = isUser ? "18px" : "26px"; // visual size

  // Tall hitbox: fills the rail vertically with almost no dead zones
  const item = document.createElement("div");
  Object.assign(item.style, {
    width: "28px",
    height: "16px",          // clickable height per turn
    display: "flex",
    justifyContent: "flex-end",
    alignItems: "center",
    cursor: "pointer",
    boxSizing: "border-box"
  });

  // Slim visual line in the middle of the hitbox
  const dot = document.createElement("div");
  Object.assign(dot.style, {
    height: "3px",           // stays slim
    width,
    borderRadius: "999px",
    background: color,
    pointerEvents: "none",   // all events handled by item
    transition: "transform 80ms ease, box-shadow 80ms ease"
  });

  // Hover / click on the big hitbox
  item.addEventListener("mouseenter", () => {
    dot.style.transform = "scaleX(1.08)";
    dot.style.boxShadow = "0 0 4px rgba(0,0,0,0.35)";
  });
  item.addEventListener("mouseleave", () => {
    dot.style.transform = "scaleX(1)";
    dot.style.boxShadow = "none";
  });
  item.addEventListener("click", () => {
    requestAnimationFrame(() => {
      article.scrollIntoView({
        behavior: "smooth",
        block: "start",   // go to top of the turn
        inline: "nearest"
      });
    });
  });

  const labelRole = isUser ? "Me" : "GPT";
  const tooltip = `${index + 1}. [${labelRole}] ${info.snippet}`;
  item.title = tooltip;

  item.appendChild(dot);
  list.appendChild(item);
}


function addEllipsis(list, totalCount) {
  const item = document.createElement("div");
  Object.assign(item.style, {
    width: "28px",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    cursor: "pointer",
    userSelect: "none"
  });

  const dots = document.createElement("div");
  dots.textContent = "⋯";
  Object.assign(dots.style, {
    fontSize: "12px",
    color: GPT_GRAY
  });

  dots.title = `Show all ${totalCount} turns`;
  dots.addEventListener("click", () => {
    railExpanded = true;
    renderRail();
  });

  item.appendChild(dots);
  list.appendChild(item);
}

function renderRail() {
  const rail = ensureRail();
  const list = rail.querySelector("#" + SIDEBAR_ID + "-list");
  if (!list) return;

  const articles = findTurnArticles();
  const total = articles.length;

  list.innerHTML = "";

  if (total === 0) return;

  // Decide which indices to show
  const headCount = 5;
  const tailCount = 7;
  const showAll = railExpanded || total <= headCount + tailCount;

  if (showAll) {
    for (let i = 0; i < total; i++) {
      const a = articles[i];
      const info = summarizeTurn(a, i);
      addDot(list, a, info, i);
    }
  } else {
    const headEnd = Math.min(headCount, total);
    const tailStart = Math.max(total - tailCount, headEnd);

    // first 5
    for (let i = 0; i < headEnd; i++) {
      const a = articles[i];
      const info = summarizeTurn(a, i);
      addDot(list, a, info, i);
    }

    // ellipsis
    if (tailStart > headEnd) {
      addEllipsis(list, total);
    }

    // last 7
    for (let i = tailStart; i < total; i++) {
      const a = articles[i];
      const info = summarizeTurn(a, i);
      addDot(list, a, info, i);
    }
  }
}

const debouncedRender = debounce(renderRail, DEBOUNCE_MS);

function setupObserver() {
  const thread = document.querySelector("#thread");
  if (!thread) return false;

  renderRail();

  const observer = new MutationObserver(debouncedRender);
  observer.observe(thread, {
    childList: true,
    subtree: true
  });

  return true;
}

(function waitForThread() {
  if (!setupObserver()) {
    const interval = setInterval(() => {
      if (setupObserver()) clearInterval(interval);
    }, 1000);
  }
})();

