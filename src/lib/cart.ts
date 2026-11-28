"use client";

import { useSyncExternalStore } from "react";
import { getProduct } from "@/data/catalog";
import { useHydrated } from "@/hooks/useHydrated";
import { calculate, describeSelection, normalize, type Selection } from "./pricing";

const CART_KEY = "changun.cart.v1";
const ORDERS_KEY = "changun.orders.v1";
/** '바로 주문' 1건. 장바구니와 따로, 이 탭(sessionStorage)에만 둔다 */
const BUYNOW_KEY = "changun.buynow";
const EVT = "changun:store";

/** 이 브라우저에 저장하지 못했을 때 보여 줄 안내 */
export const STORAGE_ERROR = "이 브라우저에 저장할 수 없어요(사생활 보호 모드나 저장공간 부족). 다른 브라우저에서 시도해 주세요.";

/** '바로 주문' 주문서 주소 */
export const BUYNOW_CHECKOUT = "/checkout?mode=buynow";

export interface CartEntry {
  id: string;
  slug: string;
  selection: Selection;
  addedAt: string;
  /** 올린 그림 (작은 미리보기와 설명만 저장, 원본은 저장하지 않음) */
  artwork?: { name: string; thumb: string; label: string };
}

export interface CartLine extends CartEntry {
  productName: string;
  lines: string[];
  total: number;
  leadDays: number;
}

export interface OrderCustomer {
  name: string;
  phone: string;
  email: string;
  zip: string;
  address: string;
  addressDetail: string;
  memo: string;
  delivery: "parcel" | "pickup";
  fileMode: "upload-later" | "design-request";
}

export interface Order {
  no: string;
  createdAt: string;
  customer: OrderCustomer;
  items: { productName: string; slug: string; lines: string[]; total: number; leadDays: number }[];
  supply: number;
  vat: number;
  shipping: number;
  grand: number;
}

/* ── 저장소 헬퍼 (SSR / 차단된 storage 에서도 죽지 않게) ── */

type Area = "local" | "session";
const storage = (area: Area) => (area === "local" ? window.localStorage : window.sessionStorage);

function read(key: string, area: Area = "local"): string {
  try {
    return storage(area).getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
}

/** 저장했으면 true. 실패하면(사생활 보호 모드·저장공간 부족) 아무것도 바뀌지 않았으니 변경도 알리지 않는다. */
function write(key: string, value: string, area: Area = "local"): boolean {
  try {
    storage(area).setItem(key, value);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(EVT));
  return true;
}

function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
}

/* useSyncExternalStore 는 같은 값이면 같은 참조를 돌려줘야 한다 → raw 문자열 기준으로 캐시 */
function makeStore<T>(key: string, fallback: T[], area: Area = "local") {
  let raw: string | null = null;
  let parsed: T[] = fallback;
  return {
    snapshot(): T[] {
      const now = read(key, area);
      if (now !== raw) {
        raw = now;
        try {
          const v = JSON.parse(now);
          parsed = Array.isArray(v) ? (v as T[]) : fallback;
        } catch {
          parsed = fallback;
        }
      }
      return parsed;
    },
    server: () => fallback,
  };
}

const EMPTY_CART: CartEntry[] = [];
const EMPTY_ORDERS: Order[] = [];
const cartStore = makeStore<CartEntry>(CART_KEY, EMPTY_CART);
const buyNowStore = makeStore<CartEntry>(BUYNOW_KEY, EMPTY_CART, "session");
const orderStore = makeStore<Order>(ORDERS_KEY, EMPTY_ORDERS);

/** 주문할 항목의 출처: 장바구니 전체, 또는 '바로 주문' 1건 */
export type LineSource = "cart" | "buynow";
const lineStores = { cart: cartStore, buynow: buyNowStore };

export const readCart = () => cartStore.snapshot();

/* ── 장바구니 ── */

/** 선택값만 저장하고 가격은 매번 데이터 파일로 다시 계산한다 (가격표를 바꿔도 장바구니가 따라감). */
function priceEntry(e: CartEntry): CartLine | null {
  const p = getProduct(e.slug);
  if (!p) return null;
  const { selection } = normalize(p, e.selection);
  const r = calculate(p, selection);
  return {
    ...e,
    selection,
    productName: p.name,
    lines: [
      ...describeSelection(p, selection),
      ...(e.artwork?.label ? [e.artwork.label] : []),
    ],
    total: r.total,
    leadDays: r.leadDays,
  };
}

export function useCartLines(source: LineSource = "cart"): { lines: CartLine[]; ready: boolean } {
  const store = lineStores[source];
  const entries = useSyncExternalStore(subscribe, store.snapshot, store.server);
  const ready = useHydrated();
  return { lines: entries.map(priceEntry).filter((x): x is CartLine => x !== null), ready };
}

export function useCartCount() {
  return useSyncExternalStore(
    subscribe,
    () => cartStore.snapshot().length,
    () => 0,
  );
}

function newEntry(slug: string, selection: Selection, artwork?: CartEntry["artwork"]): CartEntry {
  return {
    id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    slug,
    selection,
    addedAt: new Date().toISOString(),
    ...(artwork ? { artwork } : {}),
  };
}

/** 담았으면 새 항목 id, 저장하지 못했으면 null */
export function addToCart(slug: string, selection: Selection, artwork?: CartEntry["artwork"]): string | null {
  const entry = newEntry(slug, selection, artwork);
  return write(CART_KEY, JSON.stringify([...cartStore.snapshot(), entry])) ? entry.id : null;
}

/**
 * '옵션 수정': 같은 id 항목을 같은 자리에서 새 선택값·첨부로 바꾼다 (artwork 가 없으면 첨부도 뺀다).
 * 그 항목이 없거나(그새 삭제됨) 저장하지 못했으면 false.
 */
export function updateCartEntry(id: string, selection: Selection, artwork?: CartEntry["artwork"]): boolean {
  const cart = cartStore.snapshot();
  if (!cart.some((e) => e.id === id)) return false;
  const next = cart.map((e): CartEntry => (e.id === id ? { id, slug: e.slug, addedAt: e.addedAt, selection, ...(artwork ? { artwork } : {}) } : e));
  return write(CART_KEY, JSON.stringify(next));
}

export function removeFromCart(id: string) {
  return write(CART_KEY, JSON.stringify(cartStore.snapshot().filter((e) => e.id !== id)));
}

export function clearCart() {
  return write(CART_KEY, "[]");
}

/** '바로 주문': 장바구니에 넣지 않고 이 탭에 그 1건만 둔다 (주문서는 BUYNOW_CHECKOUT). 저장하지 못했으면 false. */
export function setBuyNow(slug: string, selection: Selection, artwork?: CartEntry["artwork"]): boolean {
  return write(BUYNOW_KEY, JSON.stringify([newEntry(slug, selection, artwork)]), "session");
}

/* ── 주문 ── */

export function useOrder(no: string | null): { order: Order | null; ready: boolean } {
  const orders = useSyncExternalStore(subscribe, orderStore.snapshot, orderStore.server);
  const ready = useHydrated();
  return { order: no ? (orders.find((o) => o.no === no) ?? null) : null, ready };
}

/**
 * 주문을 이 브라우저에 남기고, 주문한 출처만 비운다 (바로 주문이면 장바구니는 그대로).
 * 주문을 저장하지 못했으면 아무것도 비우지 않고 null.
 */
export function placeOrder(
  customer: OrderCustomer,
  lines: CartLine[],
  totals: { supply: number; vat: number; shipping: number; grand: number },
  source: LineSource = "cart",
): Order | null {
  const d = new Date();
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  const no = `CW${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(Math.floor(Math.random() * 10000), 4)}`;
  const order: Order = {
    no,
    createdAt: d.toISOString(),
    customer,
    items: lines.map((l) => ({
      productName: l.productName,
      slug: l.slug,
      lines: l.lines,
      total: l.total,
      leadDays: l.leadDays,
    })),
    ...totals,
  };
  if (!write(ORDERS_KEY, JSON.stringify([order, ...orderStore.snapshot()].slice(0, 20)))) return null;
  if (source === "buynow") write(BUYNOW_KEY, "[]", "session");
  else clearCart();
  return order;
}

/** 장바구니 항목을 상품 화면에서 고치는 주소. 선택값(디자인 의뢰·건수 포함)과 첨부는 주소가 아니라 그 항목에서 읽는다. */
export const editHref = (e: Pick<CartEntry, "id" | "slug">) => `/products/${e.slug}?${new URLSearchParams({ edit: e.id })}`;
