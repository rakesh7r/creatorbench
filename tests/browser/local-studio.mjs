import { expect, test as base } from "@playwright/test";

// Observe the whole session, including workers, initial navigation and file imports.
export const test = base.extend({
  context: async ({ context, baseURL }, runTest) => {
    const origin = new URL(baseURL).origin;
    const unexpected = [];
    context.on("request", request => {
      const url = new URL(request.url());
      // Next dev resolves stack frames for navigation diagnostics on the home page.
      if (url.origin === origin && url.pathname === "/__nextjs_original-stack-frames") return;
      if (["http:", "https:"].includes(url.protocol) &&
          (url.origin !== origin || request.method() !== "GET")) {
        unexpected.push(`${request.method()} ${url.origin}${url.pathname}`);
      }
    });
    await runTest(context);
    expect(unexpected, "Studios must only fetch same-origin assets").toEqual([]);
  },
});
export { expect };
