import { expect, test } from "@playwright/test";
import { addButton, addedStatus, buyNowButton, CARD, cartEntries, fillCheckout, STORAGE_ERROR, storageAlert, submitCheckoutButton } from "./helpers";

test.describe("브라우저 저장소에 쓸 수 없을 때", () => {
  test.beforeEach(async ({ page }) => {
    // 사생활 보호 모드·저장공간 부족과 같은 상황: 모든 setItem 이 예외를 던진다
    await page.addInitScript(() => {
      Storage.prototype.setItem = function () {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      };
    });
  });

  test("담기는 실패 안내만 보이고 담았다는 문구는 뜨지 않는다", async ({ page }) => {
    await page.goto(CARD);
    await addButton(page).click();
    await expect(storageAlert(page)).toHaveText(STORAGE_ERROR);
    await expect(addedStatus(page)).toHaveCount(0);
    // 헤더 장바구니 배지도 그대로 (0건이면 숫자가 없다)
    await expect(page.locator("header").getByRole("link", { name: /장바구니/ })).toHaveText("장바구니");
    // 다시 눌러 볼 수 있다
    await expect(addButton(page)).toBeEnabled();
  });

  test("바로 주문도 실패 안내를 보이고 주문서로 넘어가지 않는다", async ({ page }) => {
    await page.goto(CARD);
    await buyNowButton(page).click();
    await expect(storageAlert(page)).toHaveText(STORAGE_ERROR);
    await expect(page).toHaveURL(/\/products\/business-card\/?$/);
    await expect(buyNowButton(page)).toBeEnabled();
  });

  test("스튜디오는 '자동 저장'이라고 표시하지 않는다", async ({ page }) => {
    await page.goto("/studio");
    await expect(page.getByRole("status").filter({ hasText: "이 브라우저에 저장할 수 없어요" })).toBeVisible();
    await expect(page.getByText("이 브라우저에 자동 저장")).toHaveCount(0);
  });
});

test("주문을 저장하지 못하면 안내하고 장바구니를 비우지 않는다", async ({ page }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "changun.orders.v1") throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
  });
  await page.goto(CARD);
  await addButton(page).click();
  await expect(addedStatus(page)).toBeVisible();
  await page.goto("/checkout");
  await fillCheckout(page);
  await submitCheckoutButton(page).click();
  await expect(storageAlert(page)).toHaveText(STORAGE_ERROR);
  await expect(page).toHaveURL(/\/checkout\/?$/);
  expect(await cartEntries(page)).toHaveLength(1);
});

test("스튜디오: 용량 때문에 로고·사진을 빼고 저장하면 그 사실을 알린다", async ({ page }) => {
  // 이미지가 들어간 저장만 용량 초과로 실패하게 한다
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "changun.studio.v1" && value.includes("data:image")) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return setItem.call(this, key, value);
    };
  });
  await page.goto("/studio");
  const note = page.getByRole("status").filter({ hasText: "로고·사진은 용량 때문에 저장되지 않았어요" });
  await expect(page.getByText("이 브라우저에 자동 저장")).toBeVisible();

  await page.getByRole("button", { name: /이미지 · QR · 취향/ }).click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await page.locator('input[type="file"]').first().setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("img", { name: "로고 미리보기" })).toBeVisible();
  await expect(note).toBeVisible();
  await expect(page.getByText("이 브라우저에 자동 저장")).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("changun.studio.v1") ?? "null"));
  expect(saved?.info?.logo).toBeNull();

  // 로고를 지우면 다시 전부 저장된다
  await page.getByRole("button", { name: "로고 지우기" }).click();
  await expect(page.getByText("이 브라우저에 자동 저장")).toBeVisible();
  await expect(note).toHaveCount(0);
});
