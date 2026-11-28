import { expect, test } from "@playwright/test";
import { addButton, addedStatus, buyNowButton, buyNowEntries, CARD, cartEntries, cartItems, fillAndSubmitCheckout, qtyButton } from "./helpers";

test("담기 버튼을 연달아 눌러도 한 건만 담긴다", async ({ page }) => {
  await page.goto(CARD);
  await addButton(page).dblclick();
  await expect(addedStatus(page)).toBeVisible();
  expect(await cartEntries(page)).toHaveLength(1);

  // 화면이 바뀌기 전, 같은 순간에 두 번 눌려도 한 건
  await qtyButton(page, 500).click();
  await expect(addButton(page)).toBeEnabled();
  await addButton(page).evaluate((b: HTMLButtonElement) => {
    b.click();
    b.click();
  });
  await expect(addedStatus(page)).toBeVisible();
  expect(await cartEntries(page)).toHaveLength(2);
});

test("바로 주문은 처리 중 두 버튼을 잠그고, 그 1건만 주문하며 장바구니는 그대로 둔다", async ({ page }) => {
  await page.goto(CARD);
  // 장바구니에 2건 (200매, 100매)
  await addButton(page).click();
  await expect(addedStatus(page)).toBeVisible();
  await qtyButton(page, 100).click();
  await addButton(page).click();
  await expect(addedStatus(page)).toBeVisible();
  expect(await cartEntries(page)).toHaveLength(2);

  // 바로 주문 (300매). 주문서 화면을 늦게 받게 해서 '처리 중' 상태를 확인한다
  await qtyButton(page, 300).click();
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  await page.route(/\/checkout/, async (route) => {
    await held;
    await route.continue();
  });
  await buyNowButton(page).dblclick();
  await expect(buyNowButton(page)).toBeDisabled();
  await expect(addButton(page)).toBeDisabled();
  release();

  await expect(page).toHaveURL(/\/checkout\/?\?mode=buynow$/);
  await expect(page.getByText("주문 상품 1건")).toBeVisible();
  await expect(page.locator("aside")).toContainText("7,400원");
  expect(await buyNowEntries(page)).toHaveLength(1);
  expect(await cartEntries(page)).toHaveLength(2);

  await fillAndSubmitCheckout(page);
  const order = page.locator("main");
  await expect(order.getByRole("listitem")).toHaveCount(1);
  await expect(order).toContainText("수량: 300매");

  // 장바구니 2건은 그대로, 바로 주문 1건은 비워졌다
  expect(await cartEntries(page)).toHaveLength(2);
  expect(await buyNowEntries(page)).toHaveLength(0);
  await page.goto("/cart");
  await expect(cartItems(page)).toHaveCount(2);

  // 장바구니 주문은 예전처럼 장바구니 전체를 주문하고 비운다
  await page.getByRole("link", { name: "주문서 작성하기" }).click();
  await expect(page).toHaveURL(/\/checkout\/?$/);
  await expect(page.getByText("주문 상품 2건")).toBeVisible();
  await fillAndSubmitCheckout(page);
  await expect(page.locator("main").getByRole("listitem")).toHaveCount(2);
  expect(await cartEntries(page)).toHaveLength(0);
});
