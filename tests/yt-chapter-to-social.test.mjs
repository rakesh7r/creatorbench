import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { countXCharacters } from "../src/lib/x-longform-formatter.ts";

const moduleUrl = new URL("../src/lib/yt-chapter-to-social.ts", import.meta.url);
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    // Next resolves extensionless imports, while Node's TypeScript runner needs the file extension.
    const isToolDependency = context.parentURL === moduleUrl.href &&
      ["./chapter-builder", "./x-longform-formatter"].includes(specifier);
    return nextResolve(isToolDependency ? `${specifier}.ts` : specifier, context);
  },
});
const { buildChapterDeepLink, exportChapterSocialPack, generateChapterSocialPack, parseSocialChapters } =
  await import(moduleUrl.href).finally(() => hooks.deregister());

test("parses titled timestamps and aligns optional notes to valid chapter rows", () => {
  const chapters = parseSocialChapters(
    "Chapters\r\n- 00:00 Intro\r\n00:99 Skip me\r\n\r\n2. 2:15 — Key Point\r\n1:02:05 Wrap up\r\n10:00",
    "Start with a demo.\r\n\r\nReview the checklist.",
  );
  assert.deepEqual(chapters, [
    { start: 0, title: "Intro", takeaway: "Start with a demo." },
    { start: 135, title: "Key Point", takeaway: "" },
    { start: 3725, title: "Wrap up", takeaway: "Review the checklist." },
  ]);
  assert.deepEqual(parseSocialChapters("About the 01:00 clip\n00:00 -3 dB"), [
    { start: 0, title: "-3 dB", takeaway: "" },
  ]);
  assert.equal(generateChapterSocialPack({ chapterText: "No timestamps yet" }), null);
});

test("builds canonical chapter links from watch, share, and Shorts URLs", () => {
  assert.equal(
    buildChapterDeepLink("https://www.youtube.com/watch?v=aqz-KE-bpKQ&list=abc&t=5s#old", 135),
    "https://youtu.be/aqz-KE-bpKQ?t=135s",
  );
  assert.equal(buildChapterDeepLink("youtu.be/aqz-KE-bpKQ?si=abc", 0), "https://youtu.be/aqz-KE-bpKQ?t=0s");
  assert.equal(buildChapterDeepLink("https://m.youtube.com/shorts/aqz-KE-bpKQ", 3725), "https://youtu.be/aqz-KE-bpKQ?t=3725s");
  for (const input of ["", "https://youtube.com.evil.test/watch?v=aqz-KE-bpKQ", "https://youtube.com/playlist?list=abc", "javascript:alert(1)"]) {
    assert.equal(buildChapterDeepLink(input, 1), null);
  }
  assert.equal(buildChapterDeepLink("https://youtu.be/aqz-KE-bpKQ", -1), null);
});

test("splits long X teasers under 280 characters with sequential numbers and intact deep links", () => {
  const pack = generateChapterSocialPack({
    chapterText: "00:00 Intro\n02:15 Key Point",
    videoTitle: "Working with chapters",
    videoUrl: "https://youtu.be/aqz-KE-bpKQ",
    takeawayNotes: `\n${"One practical takeaway. ".repeat(40)}${"界".repeat(1400)} Finish here.`,
  });
  assert.ok(pack.xThread.length >= 10);
  let chapterText = "";
  for (const [index, post] of pack.xThread.entries()) {
    assert.ok(post.length <= 280);
    assert.ok(countXCharacters(post) <= 280);
    assert.ok(post.startsWith(`${index + 1}. `));
    assert.ok(post.endsWith(`https://youtu.be/aqz-KE-bpKQ?t=${index < 2 ? 0 : 135}s`));
    if (index >= 2) chapterText += post.split("\n\n")[0].replace(/^\d+\. /, "") + " ";
  }
  assert.equal(chapterText.match(/One practical takeaway\./g)?.length, 40);
  assert.equal(chapterText.match(/界/g)?.length, 1400);
  assert.ok(chapterText.trimEnd().endsWith("Finish here."));
});

test("generates a cover, one slide per chapter, and a final CTA", () => {
  const pack = generateChapterSocialPack({
    chapterText: "00:00 Intro\n02:15 Key Point",
    videoTitle: "A better workflow",
    takeawayNotes: "Show the finished result first.",
  });
  assert.deepEqual(pack.carouselSlides.map(({ kind }) => kind), ["cover", "chapter", "chapter", "cta"]);
  assert.equal(pack.carouselSlides[0].headline, "A better workflow");
  assert.deepEqual(pack.carouselSlides[1], { kind: "chapter", headline: "Intro", body: "Show the finished result first." });
  assert.match(pack.carouselSlides[2].body, /02:15/);
  assert.match(pack.carouselSlides[3].body, /Watch the full video/);
  assert.match(pack.linkedinPost, /^A better workflow[\s\S]+• Intro \(00:00\) — Show the finished result first\.[\s\S]+Which takeaway/);
  assert.equal(pack.pinnedComment, "Jump to a chapter:\n00:00 Intro\n02:15 Key Point");
});

test("exports the same deterministic drafts as Markdown and JSON", () => {
  const input = { chapterText: "00:00 Intro\n02:15 Key Point", videoUrl: "youtu.be/aqz-KE-bpKQ" };
  const pack = generateChapterSocialPack(input);
  assert.deepEqual(pack, generateChapterSocialPack(input));
  assert.match(pack.pinnedComment, /02:15 Key Point — https:\/\/youtu\.be\/aqz-KE-bpKQ\?t=135s/);
  const markdown = exportChapterSocialPack(pack, "md");
  for (const heading of ["X Teaser Thread", "LinkedIn Breakdown Post", "Instagram Carousel Outline", "Pinned Comment Index"]) {
    assert.ok(markdown.includes(`## ${heading}\n`));
  }
  assert.ok(markdown.includes(pack.xThread[2]));
  assert.deepEqual(JSON.parse(exportChapterSocialPack(pack, "json")), pack);
});
