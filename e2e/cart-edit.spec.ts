import { expect, test } from "@playwright/test";
import { addButton, addedStatus, CARD, cartEntries, cartItems, collectConsoleErrors, expectTotal, qtyButton, saveButton } from "./helpers";

test("장바구니 '옵션 수정'은 그 항목을 고친다 (디자인 의뢰·건수·첨부 유지)", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto(CARD);

  // 인쇄 파일(예시) 적용 + 디자인 의뢰 + 건수 3종 → 6,000원 × 3종 + 심플디자인 15,000원 = 33,000원
  await page.getByRole("button", { name: "앞면 예시" }).click();
  await page.getByRole("button", { name: "이 파일로 주문에 적용" }).click();
  await expect(page.getByRole("button", { name: "✓ 주문에 적용됨" })).toBeVisible();
  await page.getByRole("button", { name: "+ 디자인 의뢰하기" }).click();
  await page.locator("label", { hasText: "건수(디자인 종류)" }).locator("select").selectOption("3");
  await expectTotal(page, "33,000원");
  await addButton(page).click();
  await expect(addedStatus(page)).toBeVisible();

  await page.getByRole("link", { name: "보러가기" }).click();
  await expect(cartItems(page)).toHaveCount(1);
  await expect(cartItems(page)).toContainText("33,000원");
  const [before] = await cartEntries(page);

  await page.getByRole("link", { name: "옵션 수정" }).click();
  await expect(page).toHaveURL(new RegExp(`/products/business-card/?\\?edit=${before.id}$`));
  await expect(saveButton(page)).toBeVisible();
  // 새로고침(서버 HTML → 하이드레이션)해도 같은 상태로 시작한다
  await page.reload();
  // 그 항목의 선택값·첨부로 시작하고, 담기 버튼은 '변경 사항 저장'
  await expect(saveButton(page)).toBeVisible();
  await expect(addButton(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "− 디자인 신청 취소" })).toBeVisible();
  await expect(page.locator("label", { hasText: "건수(디자인 종류)" }).locator("select")).toHaveValue("3");
  await expect(page.locator("aside")).toContainText("인쇄 파일: sample-front.png");
  await expectTotal(page, "33,000원");

  // 수량만 500매로 → 10,000원 × 3종 + 15,000원 = 45,000원
  await qtyButton(page, 500).click();
  await expectTotal(page, "45,000원");
  await saveButton(page).click();

  await expect(page).toHaveURL(/\/cart\/?$/);
  await expect(cartItems(page)).toHaveCount(1);
  const item = cartItems(page).first();
  await expect(item).toContainText("수량: 500매 × 3종");
  await expect(item).toContainText("디자인 의뢰: 전면 심플디자인 × 1건");
  await expect(item).toContainText("인쇄 파일: sample-front.png");
  await expect(item).toContainText("45,000원");

  const after = await cartEntries(page);
  expect(after).toHaveLength(1);
  expect(after[0].id).toBe(before.id);
  expect(after[0].selection).toMatchObject({ qty: 500, sets: 3, design: { front: { type: "simple", qty: 1 } } });
  expect(after[0].artwork?.label).toBe(before.artwork?.label);
  expect(errors).toEqual([]);
});

test("고칠 항목이 없으면(삭제됨) 일반 담기로 동작한다", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  await page.goto(`${CARD}?edit=c-deleted`);
  await expect(addButton(page)).toBeVisible();
  await expect(saveButton(page)).toHaveCount(0);
  await addButton(page).click();
  await expect(addedStatus(page)).toBeVisible();
  await expect(page).toHaveURL(/edit=c-deleted/);
  expect(await cartEntries(page)).toHaveLength(1);
  expect(errors).toEqual([]);
});
