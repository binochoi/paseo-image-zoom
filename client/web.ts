import { Platform } from "react-native";
import { openViewer } from "./viewer";

// 채팅 속 이미지를 누르면 원본을 화면 가득 띄우고 확대·이동할 수 있게 한다.
// 같은 메시지에 그림이 여러 장이면 아래 작은 그림 줄, ←/→ 키, 옆으로 밀기로 넘긴다. 웹(휴대폰 브라우저 포함)에서만 동작한다.
export function startZoom(): () => void {
  if (Platform.OS !== "web") return () => {};
  const doc = (globalThis as any).document;
  let close: (() => void) | null = null;

  function onClick(e: any) {
    // 확대 창 안, 그리고 스스로 크게 보여 주는 곳(미디어 카드 등)은 건드리지 않는다.
    if (e.target.closest?.("[data-zoom-viewer], [data-no-zoom]")) return;
    const img = findImg(e.target);
    if (!img) return;
    // 아이콘처럼 작은 그림은 넘긴다.
    if (!big(img)) return;
    e.preventDefault();
    e.stopPropagation();
    close?.();
    const group = findGroup(img);
    const pages = group.map((el) => ({ src: srcOf(el), thumb: srcOf(el) }));
    close = openViewer(pages, Math.max(0, group.indexOf(img)));
  }

  const srcOf = (el: any) => el.currentSrc || el.src;
  const big = (el: any) => el.naturalWidth >= 64 || el.naturalHeight >= 64;

  // 같은 메시지에 붙은 그림들을 한 묶음으로 모은다. 위로 몇 칸 올라가며 큰 그림이 둘 이상 든 상자를 찾는다.
  function findGroup(img: any): any[] {
    let el = img.parentElement;
    for (let i = 0; el && i < 4; i++, el = el.parentElement) {
      const list = [...el.querySelectorAll("img")].filter((x: any) => big(x) && !x.closest("[data-zoom-viewer], [data-no-zoom]"));
      if (list.length > 1) return list;
    }
    return [img];
  }

  // 앱 화면에서는 그림 위에 겉 상자가 덮여 있어, 바로 위 두 칸까지 올라가며 img를 찾는다.
  function findImg(el: any): any {
    for (let i = 0; el && i < 3; i++, el = el.parentElement) {
      if (el.tagName === "IMG") return el;
      const img = el.querySelector?.(":scope > img");
      if (img) return img;
    }
    return null;
  }

  doc.addEventListener("click", onClick, true);
  return () => {
    close?.();
    doc.removeEventListener("click", onClick, true);
  };
}
