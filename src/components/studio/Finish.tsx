"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, FileDown, ShoppingCart, XCircle } from "lucide-react";
import { getProduct } from "@/data/catalog";
import { addToCart, readCart } from "@/lib/cart";
import { normalize } from "@/lib/pricing";
import { designToPdf, downloadBytes, downloadText, sideToPng, sideToSvg } from "@/studio/exporters";
import type { FontSet } from "@/studio/fonts";
import { boxOf } from "@/studio/geometry";
import { preflight, summarize, type Check } from "@/studio/preflight";
import { CARD, cardSize, type CardInfo, type Design, type SideKey } from "@/studio/types";
import { cn } from "@/lib/utils";
import { CardSvg } from "./CardSvg";
import { CARD_SLUG, CardOnPaper, PaperCompare, PaperPicker, PaperSummary, paperById } from "./PaperPicker";

const ICON = { pass: CheckCircle2, warn: AlertTriangle, fail: XCircle } as const;
const TONE = { pass: "text-brand", warn: "text-[#8a5a06]", fail: "text-danger" } as const;

/** 스튜디오에서 바로 주문할 때의 수량 */
const ORDER_QTY = 200;
/** 장바구니 미리보기 폭 (px) */
const THUMB_W = 160;

export function Finish({ design, info, fonts, paperId, onPaper, onFix }: { design: Design; info: CardInfo; fonts: FontSet | null; paperId: string | undefined; onPaper: (id: string) => void; onFix: (t: NonNullable<Check["target"]>) => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<"paper" | "trim">("paper");
  const paper = paperById(paperId);
  // 뒷면에 실제로 보이는 요소가 있을 때만 양면 (비워 둔 정보에 연결된 글자처럼 숨은 요소는 세지 않는다)
  const hasBack = design.back.elements.some((el) => boxOf(el, info, fonts) !== null);
  const [error, setError] = useState<string | null>(null);
  const checks = preflight(design, info, fonts, paper);
  const sum = summarize(checks);
  const blocked = sum.fail > 0 || !fonts;

  // 주문 사양: 고른 용지 · 단면/양면 · 200매. 스튜디오 명함은 90×50mm 규격이다 (세로형은 같은 크기를 세운 것)
  const product = getProduct(CARD_SLUG);
  const selection = product
    ? normalize(product, {
        paper: paper.id,
        size: product.sizes.find((s) => s.w === CARD.w && s.h === CARD.h)?.id ?? product.sizes[0].id,
        side: hasBack ? "double" : "single",
        qty: ORDER_QTY,
        sets: 1,
        finishes: [],
      }).selection
    : null;
  const sideName = product?.sides?.find((s) => s.id === selection?.side)?.name;

  const orderDesign = async () => {
    if (blocked || busy || !fonts || !selection) return;
    setBusy("order");
    setError(null);
    try {
      const thumb = await sideToPng(design.front, info, fonts, THUMB_W, cardSize(design.orientation));
      const id = addToCart(CARD_SLUG, selection, { name: "CARD STUDIO 디자인", thumb, label: `CARD STUDIO 디자인 · ${design.templateName} · ${paper.name}` });
      // 저장 공간이 모자라면 장바구니 저장이 조용히 실패하므로, 실제로 담겼는지 확인한다
      if (!readCart().some((e) => e.id === id)) {
        setError("브라우저 저장 공간이 부족해 장바구니에 담지 못했어요.");
        setBusy(null);
        return;
      }
      // 이동이 끝날 때까지 버튼을 잠가 두어 두 번 담기지 않게 한다
      router.push("/cart");
    } catch {
      setError("주문할 디자인을 준비하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setBusy(null);
    }
  };
  // 파일 이름은 영문·숫자만 쓴다 (브라우저와 인쇄소 시스템에서 한글 이름이 깨지는 경우가 있다)
  const base = "namecard";

  const run = async (id: string, job: (f: FontSet) => Promise<void>) => {
    if (!fonts) return;
    setBusy(id);
    setError(null);
    try {
      await job(fonts);
    } catch {
      setError("파일을 만들지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  };
  const pdf = (sides: SideKey[], suffix: string) => run(`pdf-${suffix}`, async (f) => downloadBytes(await designToPdf(design, info, f, sides, paper.name), `${base}-${suffix}.pdf`));
  const svg = (side: SideKey, outline: boolean) =>
    run(`svg-${side}-${outline}`, async (f) => downloadText(await sideToSvg(design[side], info, f, outline, cardSize(design.orientation)), `${base}-${side}${outline ? "-outlined" : "-editable"}.svg`, "image/svg+xml"));

  const btn = "flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40";
  const order: Check["level"][] = ["fail", "warn", "pass"];

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">용지 고르기</h2>
          <div className="inline-flex rounded-lg border-2 border-line bg-white p-0.5 text-sm font-bold">
            {([["paper", "용지에 인쇄된 모습"], ["trim", "재단선 보기"]] as const).map(([v, t]) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={cn("rounded-md px-3 py-1.5", view === v ? "bg-brand text-white" : "hover:bg-brand-soft")}>{t}</button>
            ))}
          </div>
        </div>
        <div className={cn("grid grid-cols-2 gap-4 rounded-2xl p-4 sm:p-6", design.orientation !== "portrait" && "max-sm:grid-cols-1", view === "paper" ? "bg-[#e6e8e5]" : "bg-surface")}>
          {(["front", "back"] as SideKey[]).map((k) => (
            <figure key={k}>
              {view === "paper" ? (
                <CardOnPaper side={design[k]} info={info} fonts={fonts} paper={paper} size={cardSize(design.orientation)} />
              ) : (
                <CardSvg side={design[k]} info={info} fonts={fonts} guides size={cardSize(design.orientation)} className="w-full shadow-lg" />
              )}
              <figcaption className="mt-1.5 text-center text-xs text-mute">{k === "front" ? "앞면" : "뒷면"}{view === "trim" && " · 분홍 실선 재단선, 초록 점선 안전 영역"}</figcaption>
            </figure>
          ))}
        </div>
        {view === "paper" && <p className="mt-2 text-xs text-mute">※ 내 디자인을 고른 용지의 질감·색 위에 겹쳐 흉내 낸 모습이에요. 실제 인쇄 색과 질감은 실물 샘플로 확인해 주세요.</p>}
        <div className="mt-3"><PaperSummary paper={paper} double={hasBack} /></div>
        <div className="mt-3"><PaperPicker value={paper.id} onChange={onPaper} /></div>
        <div className="mt-4"><PaperCompare paper={paper} /></div>

        <h2 className="mb-2 mt-8 text-lg font-extrabold">인쇄 규격 자동 검사</h2>
        <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="font-bold text-danger">실패 {sum.fail}</span><span className="font-bold text-[#8a5a06]">경고 {sum.warn}</span><span className="font-bold text-brand">통과 {sum.pass}</span>
          <span className="text-mute">{sum.fail ? "실패 항목을 고쳐야 주문하거나 내려받을 수 있어요." : sum.warn ? "경고는 확인만 하고 주문하거나 내려받을 수 있어요." : "모든 항목을 통과했어요."}</span>
        </p>
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {order.flatMap((lv) => checks.filter((c) => c.level === lv)).map((c) => {
            const Icon = ICON[c.level];
            return (
              <li key={c.id} className="flex items-start gap-3 p-3">
                <Icon size={18} className={cn("mt-0.5 shrink-0", TONE[c.level])} />
                <div className="min-w-0 flex-1 text-sm"><p className="font-bold">{c.title}</p><p className="text-xs text-mute">{c.detail}</p></div>
                {c.target && c.level !== "pass" && <button type="button" onClick={() => onFix(c.target!)} className="shrink-0 rounded-lg border-2 border-line px-2.5 py-1 text-xs font-bold hover:border-brand/50">편집기에서 보기</button>}
              </li>
            );
          })}
        </ul>
      </div>

      <aside className="lg:sticky lg:top-[150px] lg:self-start">
        <div className="rounded-2xl border-2 border-brand p-5">
          <p className="font-extrabold">인쇄 주문</p>
          <p className="mt-1 text-xs text-mute">{paper.name}{sideName && ` · ${sideName}`} · {ORDER_QTY}매로 장바구니에 담아요</p>
          <button type="button" disabled={blocked || !!busy || !selection} onClick={orderDesign} className={cn(btn, "mt-3 h-12 w-full rounded-xl bg-brand text-[15px] text-white hover:bg-brand-dark")}>
            <ShoppingCart size={17} /> {busy === "order" ? "장바구니에 담는 중…" : "이 디자인으로 주문하기"}
          </button>
          {!fonts && <p className="mt-3 text-xs text-[#8a5a06]">글꼴 파일을 불러오는 중이에요. 잠시만 기다려 주세요.</p>}
          {sum.fail > 0 && <p className="mt-3 text-xs text-danger">실패 항목 {sum.fail}개를 고치면 주문하거나 내려받을 수 있어요.</p>}
          {error && <p role="alert" className="mt-3 text-xs text-danger">{error}</p>}

          <p className="mt-5 border-t border-line pt-4 font-extrabold">파일 내려받기</p>
          <p className="mt-1 text-xs text-mute">재단 {cardSize(design.orientation).w}×{cardSize(design.orientation).h}mm · 도련 {CARD.bleed}mm · 벡터 · 용지 {paper.name}</p>

          <p className="mb-1.5 mt-4 text-xs font-bold text-mute">인쇄용 PDF (글자 윤곽선 · CMYK 값 · 재단선 표시)</p>
          <div className="grid gap-2">
            <button type="button" disabled={blocked || !!busy} onClick={() => pdf(["front", "back"], "front-back")} className={cn(btn, "bg-brand text-white hover:bg-brand-dark")}><FileDown size={16} /> {busy === "pdf-front-back" ? "만드는 중…" : "PDF · 앞면 + 뒷면 (2쪽)"}</button>
            <button type="button" disabled={blocked || !!busy} onClick={() => pdf(["front"], "front")} className={cn(btn, "border-2 border-brand text-brand hover:bg-brand-soft")}>{busy === "pdf-front" ? "만드는 중…" : "PDF · 앞면만 (단면 명함)"}</button>
          </div>

          <p className="mb-1.5 mt-5 text-xs font-bold text-mute">편집용 SVG (글자를 고칠 수 있음 · 사용한 글꼴이 설치돼 있어야 함)</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={blocked || !!busy} onClick={() => svg("front", false)} className={cn(btn, "border-2 border-line hover:border-brand/50")}>SVG 앞면</button>
            <button type="button" disabled={blocked || !!busy} onClick={() => svg("back", false)} className={cn(btn, "border-2 border-line hover:border-brand/50")}>SVG 뒷면</button>
          </div>
          <p className="mb-1.5 mt-4 text-xs font-bold text-mute">윤곽선 SVG (글꼴 없이도 모양이 같음)</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={blocked || !!busy} onClick={() => svg("front", true)} className={cn(btn, "border-2 border-line hover:border-brand/50")}>SVG 앞면</button>
            <button type="button" disabled={blocked || !!busy} onClick={() => svg("back", true)} className={cn(btn, "border-2 border-line hover:border-brand/50")}>SVG 뒷면</button>
          </div>

          <ul className="mt-4 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-mute">
            <li>PDF와 SVG는 일러스트레이터에서 열 수 있어요. 정식 .ai 파일은 아직 만들지 않습니다.</li>
            <li>CMYK 값은 화면색을 계산식으로 바꾼 것이라, 실물 샘플 인쇄로 색을 꼭 확인해 주세요.</li>
            <li>시연 단계라 결제 없이 내려받을 수 있어요.</li>
          </ul>
        </div>
      </aside>
    </div>
  );
}
