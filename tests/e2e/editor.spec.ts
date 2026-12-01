import { expect, test } from "@playwright/test";

test("opens the statically exported editor directly", async ({ page }) => {
  const errors: Error[] = [];
  const fonts: string[] = [];
  page.on("pageerror", (error) => errors.push(error));
  page.on("response", (response) => {
    if (response.ok() && response.request().resourceType() === "font") {
      fonts.push(response.url());
    }
  });

  const response = await page.goto("/editor/", { waitUntil: "load" });
  expect(response?.ok()).toBe(true);
  const heading = page.getByTestId("editor-heading");
  await expect(heading).toBeVisible();
  await expect(heading).toHaveText("Редактор процессов");
  await expect(heading).toHaveAccessibleName("Редактор процессов");
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("ru");

  const loadedFaces = await page.evaluate(async () => {
    const faces = await document.fonts.load('600 24px "Inter Variable"', "Редактор");
    return faces.filter((face) => face.status === "loaded").length;
  });
  expect(loadedFaces).toBeGreaterThan(0);
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.every((url) => new URL(url).origin === new URL(page.url()).origin)).toBe(true);
  expect(errors.map((error) => error.stack ?? error.message)).toEqual([]);
});
