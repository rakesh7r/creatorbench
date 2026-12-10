import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createShowPreset,
  DEFAULT_GUEST_COLLAB_PREP,
  generateGuestBriefMarkdown,
  generateGuestInviteEmail,
  generatePrintableGuestBriefHtml,
  parseShowPresets,
  serializeShowPresets,
} from "../src/lib/yt-guest-collab-prep.ts";

const brief = {
  ...DEFAULT_GUEST_COLLAB_PREP,
  showName: "  The Creative Exchange ",
  hostName: "Morgan Lee",
  timezone: "America/New_York",
  recordingAt: "2027-01-12T14:30",
  recordingLink: "https://example.com/session?id=4&guest=alex",
  guestName: "Alex Rivera",
  guestBio: "Alex runs an independent studio.",
  episodeAngle: "Building a sustainable freelance practice.",
  questions: [
    "What did your first client need?",
    "  ",
    "How did you set your rate?",
    "What went wrong early on?",
    "When should a freelancer say no?",
    "What can listeners try this week?",
  ].join("\r\n"),
  techChecklist: ["headphones", "quietRoom"],
  deliverables: "Send a headshot before Tuesday.",
  promoPolicy: "Approve clips before they go live.",
};

test("Markdown brief includes the recording details, five ordered questions, and selected checklist items", () => {
  const markdown = generateGuestBriefMarkdown(brief);
  assert.match(markdown, /^# The Creative Exchange \| Guest Brief\n/);
  assert.match(markdown, /\*\*Recording:\*\* 2027-01-12 at 14:30 \(America\/New\\_York\)/);
  assert.ok(markdown.includes(`- **Join:** <${brief.recordingLink}>`));
  assert.match(markdown, /## Guest Bio\n\nAlex runs an independent studio\./);
  assert.match(markdown, /## Episode Angle\n\nBuilding a sustainable freelance practice\./);
  assert.deepEqual(markdown.match(/^\d+\. .+$/gm), [
    "1. What did your first client need?",
    "2. How did you set your rate?",
    "3. What went wrong early on?",
    "4. When should a freelancer say no?",
    "5. What can listeners try this week?",
  ]);
  assert.match(markdown, /- \[ \] Wear headphones/);
  assert.match(markdown, /- \[ \] Record in a quiet room/);
  assert.doesNotMatch(markdown, /Select your microphone|Face a light source/);
  assert.match(markdown, /\*\*Deliverables:\*\* Send a headshot before Tuesday\./);
  assert.match(markdown, /\*\*Promo & clips:\*\* Approve clips before they go live\./);
});

test("invite copies a plain text subject, greeting, logistics, and reply request", () => {
  const email = generateGuestInviteEmail(brief);
  assert.match(email, /^Subject: Guest recording for The Creative Exchange\n\nHi Alex Rivera,\n\n/);
  assert.ok(email.includes(`When: 2027-01-12 at 14:30 (America/New_York)\nJoin: ${brief.recordingLink}\nEpisode angle: ${brief.episodeAngle}`));
  assert.match(email, /Questions we may cover\n1\. What did your first client need\?/);
  assert.match(email, /Before we record\n- Wear headphones/);
  assert.match(email, /Promo and clips: Approve clips before they go live\./);
  assert.match(email, /Please reply to confirm[^\n]+\n\nThanks,\nMorgan Lee$/);
  assert.doesNotMatch(email, /\*\*|##|Alex runs an independent studio/);

  const unscheduled = generateGuestInviteEmail({ ...brief, recordingAt: "", recordingLink: "" });
  assert.match(unscheduled, /When: To be confirmed/);
  assert.doesNotMatch(unscheduled, /^Join:/m);
});

test("show presets round trip and retain the new episode's guest and recording details", () => {
  const preset = createShowPreset(brief);
  assert.deepEqual(preset, {
    showName: "The Creative Exchange",
    hostName: "Morgan Lee",
    timezone: "America/New_York",
    techChecklist: ["headphones", "quietRoom"],
    deliverables: brief.deliverables,
    promoPolicy: brief.promoPolicy,
  });
  const serialized = serializeShowPresets([brief, { ...preset, showName: "Second show" }]);
  const presets = parseShowPresets(serialized);
  assert.deepEqual(presets, [preset, { ...preset, showName: "Second show" }]);
  assert.doesNotMatch(serialized, /Alex Rivera|recordingLink|recordingAt|questions/);

  const nextEpisode = {
    ...DEFAULT_GUEST_COLLAB_PREP,
    guestName: "Taylor Brooks",
    recordingLink: "https://example.com/new-session",
    ...presets[0],
  };
  assert.equal(nextEpisode.guestName, "Taylor Brooks");
  assert.equal(nextEpisode.recordingLink, "https://example.com/new-session");
  assert.equal(nextEpisode.timezone, brief.timezone);
});

test("preset parsing tolerates missing, corrupt, and unexpected saved data", () => {
  assert.deepEqual(parseShowPresets(null), []);
  assert.deepEqual(parseShowPresets("{not json}"), []);
  assert.deepEqual(parseShowPresets('{"showName":"Not an array"}'), []);
  assert.deepEqual(parseShowPresets(JSON.stringify([
    null,
    { ...brief, techChecklist: ["unsupported"] },
    { ...brief, showName: "  " },
    brief,
  ])), [createShowPreset(brief)]);
});

test("printable HTML preserves safe recording links and escapes entered markup", () => {
  const html = generatePrintableGuestBriefHtml({ ...brief, showName: "<Guest & Co.>" });
  assert.match(html, /<title>&lt;Guest &amp; Co\.&gt; \| Guest Brief<\/title>/);
  assert.match(html, /href="https:\/\/example\.com\/session\?id=4&amp;guest=alex"/);
  assert.match(html, /@media print/);
  assert.match(html, /<ol><li>What did your first client need\?<\/li>/);

  const longLink = `https://example.com/${"a".repeat(200)}`;
  const compact = generatePrintableGuestBriefHtml({ ...brief, recordingLink: longLink });
  assert.ok(compact.includes(`href="${longLink}"`));
  assert.ok(compact.includes(`>${longLink.slice(0, 99)}…</a>`));

  const unsafe = generatePrintableGuestBriefHtml({
    ...brief,
    guestBio: '<img src="x" onerror="alert(1)">',
    recordingLink: "javascript:alert(1)",
  });
  assert.doesNotMatch(unsafe, /<img|href="javascript:/);
  assert.match(unsafe, /&lt;img src=&quot;x&quot;/);
});
