// 그림을 화면 가득 띄우고 자유롭게 확대·이동하는 창. 웹에서만 쓴다.
// 휠·두 손가락으로 확대하고, 끌어서 옮기고, 두 번 눌러 확대하거나 되돌린다.
// 오른쪽 위 내려받기 단추로 지금 그림을 내려받는다.
// 확대하지 않았을 때 바깥을 누르거나 Esc를 누르면 닫힌다.
// 그림 주소를 아직 받는 중이면(Promise) 창을 먼저 열고, 다 뜰 때까지 위쪽에 로딩 막대를 보여 준다.
// 여러 장을 받으면 아래에 작은 그림 줄을 두고, ←/→ 키나 작은 그림을 누르거나 옆으로 밀어 넘긴다.

const MAX = 12;

type Src = string | Promise<string> | (() => string | Promise<string>);
export type Page = { src: Src; thumb?: string | null };

export function openViewer(first: Src | Page[], start = 0): () => void {
  const pages: Page[] = Array.isArray(first) ? first : [{ src: first }];
  let index = Math.min(Math.max(0, start), pages.length - 1);
  const doc = (globalThis as any).document;
  const box = doc.createElement("div");
  box.setAttribute("data-zoom-viewer", "");
  Object.assign(box.style, {
    position: "fixed", inset: "0", zIndex: "99999", background: "rgba(0,0,0,0.92)",
    overflow: "hidden", touchAction: "none", userSelect: "none", cursor: "zoom-in",
  });
  const img = doc.createElement("img");
  img.draggable = false;
  Object.assign(img.style, { position: "absolute", left: "0", top: "0", transformOrigin: "0 0", willChange: "transform", visibility: "hidden" });
  // 로딩 막대: 얇은 줄 위로 짧은 막대가 왼쪽에서 오른쪽으로 계속 흐른다.
  const bar = doc.createElement("div");
  Object.assign(bar.style, { position: "absolute", left: "0", right: "0", top: "0", height: "4px", overflow: "hidden", background: "rgba(255,255,255,0.15)" });
  const run = doc.createElement("div");
  Object.assign(run.style, { width: "30%", height: "100%", background: "#fff" });
  bar.appendChild(run);
  run.animate([{ transform: "translateX(-100%)" }, { transform: "translateX(340%)" }], { duration: 1100, iterations: Infinity, easing: "ease-in-out" });
  const hint = doc.createElement("div");
  Object.assign(hint.style, {
    position: "absolute", left: "50%", bottom: "16px", transform: "translateX(-50%)", padding: "4px 10px",
    borderRadius: "8px", background: "rgba(0,0,0,0.6)", color: "#fff", font: "600 13px system-ui", pointerEvents: "none",
  });
  const shut = doc.createElement("button");
  shut.textContent = "✕";
  shut.setAttribute("aria-label", "Close");
  Object.assign(shut.style, {
    position: "absolute", right: "16px", top: "16px", width: "40px", height: "40px", borderRadius: "20px", border: "0",
    background: "rgba(0,0,0,0.55)", color: "#fff", fontSize: "18px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
  });
  // 내려받기 단추: 닫기 단추 왼쪽에 둔다.
  const save = shut.cloneNode() as any;
  // 아래 화살표와 받침 모양의 내려받기 그림.
  save.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;margin:auto;pointer-events:none"><path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M5 20h14"/></svg>';
  save.setAttribute("aria-label", "Download");
  save.title = "Download";
  save.style.right = "64px";
  box.append(img, bar, hint, save, shut);
  // 여러 장일 때만 아래에 작은 그림 줄을 둔다.
  const thumbs: any[] = [];
  if (pages.length > 1) {
    const strip = doc.createElement("div");
    strip.setAttribute("data-strip", "");
    Object.assign(strip.style, {
      position: "absolute", left: "50%", bottom: "16px", transform: "translateX(-50%)", maxWidth: "calc(100% - 32px)",
      display: "flex", gap: "8px", padding: "8px", borderRadius: "10px", background: "rgba(0,0,0,0.5)", overflowX: "auto",
    });
    pages.forEach((page, i) => {
      const t = doc.createElement("div");
      Object.assign(t.style, {
        flex: "0 0 auto", width: "72px", height: "52px", borderRadius: "4px", cursor: "pointer", outlineOffset: "0",
        background: page.thumb ? `center / cover no-repeat url("${page.thumb}")` : "rgba(255,255,255,0.15)",
      });
      t.addEventListener("click", () => go(i));
      thumbs.push(t);
      strip.appendChild(t);
    });
    box.appendChild(strip);
    hint.style.bottom = "92px";
  }
  doc.body.appendChild(box);

  // fit: 화면에 꼭 맞는 배율. scale·x·y: 지금 배율과 위치.
  let fit = 1, scale = 1, x = 0, y = 0;
  const view = () => ({ w: box.clientWidth, h: box.clientHeight });

  function draw() {
    const { w, h } = view();
    const iw = img.naturalWidth * scale, ih = img.naturalHeight * scale;
    // 그림이 화면보다 작으면 가운데에 두고, 크면 빈틈이 생기지 않게 막는다.
    x = iw <= w ? (w - iw) / 2 : Math.min(0, Math.max(w - iw, x));
    y = ih <= h ? (h - ih) / 2 : Math.min(0, Math.max(h - ih, y));
    img.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    hint.textContent = (pages.length > 1 ? `${index + 1} / ${pages.length} · ` : "") + `${Math.round(scale * 100)}%`;
    box.style.cursor = scale > fit * 1.01 ? "grab" : "zoom-in";
  }

  function reset() {
    const { w, h } = view();
    fit = Math.min(1, w / img.naturalWidth, h / img.naturalHeight);
    scale = fit;
    draw();
  }

  // (cx, cy) 점을 그대로 둔 채 배율을 바꾼다.
  function zoomAt(next: number, cx: number, cy: number) {
    next = Math.min(MAX, Math.max(fit, next));
    x = cx - ((cx - x) * next) / scale;
    y = cy - ((cy - y) * next) / scale;
    scale = next;
    draw();
  }

  const zoomed = () => scale > fit * 1.01;
  const at = (e: any) => {
    const r = box.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  // 다 떠야 크기를 알 수 있으니, 그 전에는 확대·이동을 받지 않는다.
  const ready = () => img.naturalWidth > 0 && img.complete;
  img.addEventListener("load", () => {
    bar.style.display = "none";
    img.style.visibility = "visible";
    reset();
  });
  img.addEventListener("error", () => fail("Could not load the image"));
  function fail(text: string) {
    bar.style.display = "none";
    hint.textContent = text;
  }

  // i번째 그림을 띄운다. 늦게 온 앞 그림 주소는 버린다.
  let turn = 0;
  function show(i: number) {
    index = i;
    const mine = ++turn;
    thumbs.forEach((t, k) => Object.assign(t.style, { opacity: k === i ? "1" : "0.45", outline: k === i ? "2px solid #fff" : "none" }));
    thumbs[i]?.scrollIntoView({ block: "nearest", inline: "nearest" });
    img.style.visibility = "hidden";
    img.removeAttribute("src");
    bar.style.display = "";
    hint.textContent = "Loading…";
    const { src } = pages[i]!;
    Promise.resolve()
      .then(() => (typeof src === "function" ? src() : src))
      .then(
        (url) => {
          if (open && mine === turn) img.src = url;
        },
        (reason: unknown) => mine === turn && fail(reason instanceof Error ? reason.message : String(reason)),
      );
  }
  function go(i: number) {
    if (i >= 0 && i < pages.length && i !== index) show(i);
  }

  box.addEventListener("wheel", (e: any) => {
    e.preventDefault();
    if (!ready()) return;
    const [cx, cy] = at(e);
    // 트랙패드 집기는 ctrlKey가 붙어 오고 값이 작다.
    const speed = e.ctrlKey ? 0.01 : 0.002;
    zoomAt(scale * Math.exp(-e.deltaY * speed), cx, cy);
  }, { passive: false });

  // 손가락·마우스 누름을 모아 끌기와 두 손가락 확대를 한다.
  const downs = new Map<number, [number, number]>();
  let pinch = 0, moved = false, lastTap = 0, onBack = false, from = [0, 0], two = false;

  box.addEventListener("pointerdown", (e: any) => {
    if (e.target === shut || e.target === save || e.target.closest?.("[data-strip]")) return;
    onBack = e.target === box;
    box.setPointerCapture(e.pointerId);
    downs.set(e.pointerId, at(e) as [number, number]);
    moved = false;
    if (downs.size === 1) {
      from = at(e);
      two = false;
    }
    if (downs.size === 2) {
      two = true;
      const [a, b] = [...downs.values()];
      pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
  });

  box.addEventListener("pointermove", (e: any) => {
    const old = downs.get(e.pointerId);
    if (!old) return;
    const now = at(e) as [number, number];
    downs.set(e.pointerId, now);
    if (!ready()) return;
    if (downs.size === 2) {
      const [a, b] = [...downs.values()];
      const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomAt((scale * gap) / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pinch = gap;
      moved = true;
      return;
    }
    const dx = now[0] - old[0], dy = now[1] - old[1];
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    if (zoomed()) {
      x += dx;
      y += dy;
      box.style.cursor = "grabbing";
      draw();
    }
  });

  function up(e: any) {
    if (!downs.delete(e.pointerId)) return;
    if (downs.size < 2) pinch = 0;
    // 확대하지 않은 채 한 손가락으로 옆으로 밀면 다음·이전 그림으로 넘긴다.
    const [ex, ey] = at(e);
    const dx = ex - from[0]!, dy = ey - from[1]!;
    if (!downs.size && !two && !zoomed() && pages.length > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      go(index + (dx < 0 ? 1 : -1));
      return;
    }
    if (moved || downs.size) return;
    const [cx, cy] = at(e);
    const now = Date.now();
    if (now - lastTap < 300 && ready()) {
      // 두 번 누르면 그 자리를 크게, 이미 크면 처음으로.
      lastTap = 0;
      clearTimeout(single);
      if (zoomed()) reset();
      else zoomAt(Math.max(fit * 3, 1), cx, cy);
      return;
    }
    lastTap = now;
    // 한 번만 누른 것이 확실해지면, 확대 안 한 상태에서 그림 바깥을 누른 경우에만 닫는다.
    const outside = onBack;
    single = setTimeout(() => {
      if (outside && !zoomed()) close();
    }, 300);
  }
  let single: any = 0;
  box.addEventListener("pointerup", up);
  box.addEventListener("pointercancel", (e: any) => downs.delete(e.pointerId));

  function onKey(e: any) {
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft" && pages.length > 1) go(index - 1);
    else if (e.key === "ArrowRight" && pages.length > 1) go(index + 1);
    else if (!ready()) return;
    else if (e.key === "0") reset();
    else if (e.key === "+" || e.key === "=") zoomAt(scale * 1.5, view().w / 2, view().h / 2);
    else if (e.key === "-") zoomAt(scale / 1.5, view().w / 2, view().h / 2);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
  const onResize = () => (!ready() ? undefined : zoomed() ? draw() : reset());
  shut.addEventListener("click", () => close());
  save.addEventListener("click", () => download());
  doc.addEventListener("keydown", onKey, true);
  (globalThis as any).addEventListener("resize", onResize);

  // 지금 보이는 그림을 파일로 내려받는다. 다른 곳 주소라 못 읽으면 새 창으로 연다.
  async function download() {
    const url = img.currentSrc || img.src;
    if (!url || !ready()) return;
    const a = doc.createElement("a");
    try {
      const blob = await (await fetch(url)).blob();
      const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg").replace(/\+.*/, "");
      const name = url.startsWith("http") ? url.split(/[?#]/)[0]!.split("/").pop() : "";
      a.download = name && name.includes(".") ? name : `image-${index + 1}.${ext}`;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {
      a.href = url;
      a.target = "_blank";
      a.click();
    }
  }

  let open = true;
  show(index);
  function close() {
    if (!open) return;
    open = false;
    clearTimeout(single);
    doc.removeEventListener("keydown", onKey, true);
    (globalThis as any).removeEventListener("resize", onResize);
    box.remove();
  }
  return close;
}
