import { expect, type Page } from "@playwright/test";

export const CARD = "/products/business-card";

export const STORAGE_ERROR = "이 브라우저에 저장할 수 없어요(사생활 보호 모드나 저장공간 부족). 다른 브라우저에서 시도해 주세요.";

interface StoredEntry {
  id: string;
  slug: string;
  selection: { qty: number; sets: number; design?: { front: { type: string; qty: number } } | null };
  artwork?: { label: string };
}

/** 장바구니 (localStorage) */
export const cartEntries = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("changun.cart.v1") ?? "[]") as StoredEntry[]);

/** 바로 주문 1건 (sessionStorage) */
export const buyNowEntries = (page: Page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem("changun.buynow") ?? "[]") as StoredEntry[]);

export const addButton = (page: Page) => page.getByRole("button", { name: "장바구니", exact: true });
export const saveButton = (page: Page) => page.getByRole("button", { name: "변경 사항 저장" });
export const buyNowButton = (page: Page) => page.getByRole("button", { name: "바로 주문" });
export const qtyButton = (page: Page, qty: number) => page.getByRole("button", { name: new RegExp(`^${qty.toLocaleString("ko-KR")}매`) });
export const addedStatus = (page: Page) => page.getByRole("status").filter({ hasText: "장바구니에 담았어요" });
export const storageAlert = (page: Page) => page.getByRole("alert").filter({ hasText: "이 브라우저에 저장할 수 없어요" });

/** 상품 화면 가격 패널의 합계 */
export async function expectTotal(page: Page, total: string) {
  await expect(page.locator("aside")).toContainText(new RegExp(`합계\\s*\\(VAT 별도\\)\\s*${total}`));
}

/** 장바구니 화면의 항목들 ('옵션 수정' 링크가 있는 줄) */
export const cartItems = (page: Page) => page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "옵션 수정" }) });

/** 콘솔 오류(하이드레이션 불일치 등)를 모은다 */
export function collectConsoleErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** 시연용 주문서 작성 (제출은 하지 않는다) */
export async function fillCheckout(page: Page) {
  await page.getByRole("textbox", { name: "이름 *" }).fill("홍길동");
  await page.getByRole("textbox", { name: "휴대폰 *" }).fill("01012345678");
  await page.getByRole("textbox", { name: "이메일 *" }).fill("demo@example.com");
  await page.getByRole("textbox", { name: "우편번호 *" }).fill("04524");
  await page.getByRole("textbox", { name: "주소 *", exact: true }).fill("서울시 중구 세종대로 110");
  await page.getByRole("checkbox").check();
}

export const submitCheckoutButton = (page: Page) => page.getByRole("button", { name: "주문서 제출하기" });

/** 주문서 작성 후 제출 → 주문 접수 화면 */
export async function fillAndSubmitCheckout(page: Page) {
  await fillCheckout(page);
  await submitCheckoutButton(page).click();
  await expect(page.getByRole("heading", { name: "주문서가 접수되었어요" })).toBeVisible();
}
