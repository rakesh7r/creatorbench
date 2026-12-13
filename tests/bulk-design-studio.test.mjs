import assert from "node:assert/strict";
import { test } from "node:test";
import { assignFields, designFilenames, parseRoster } from "../src/lib/bulk-design-studio/index.ts";

test("CSV keeps quoted commas, escaped quotes, line breaks and leading zeros", () => {
  assert.deepEqual(parseRoster('\uFEFF Name ,Course,ID\r\n"Kim, Jo","Art ""I""\r\nLab",007\r\n\r\n'), {
    headers: ["Name", "Course", "ID"],
    rows: [["Kim, Jo", 'Art "I"\r\nLab', "007"]],
  });
});

test("invalid rosters identify the header or row to repair", () => {
  for (const [csv, message] of [
    ["", /header/i],
    ["Name,,Date\nA,B,C", /header.*2/i],
    ["Name, name \nA,B", /duplicate.*name/i],
    ["Name,Course", /add.*row/i],
    ["Name,Course\nA,B\nC", /row 3.*2 fields/i],
    ['Name,Course\nA,"Unfinished', /quot/i],
  ]) assert.match(parseRoster(csv).error, message);
});

test("field assignments follow headers and catch missing names before export", () => {
  const roster = parseRoster("Team,Member,Date\nSun,Ada,June\nBow,Sam,May");
  const fields = { name: "Member", detail: "Team", date: "" };
  assert.deepEqual(assignFields(roster, fields), [
    { name: "Ada", detail: "Sun", date: "" },
    { name: "Sam", detail: "Bow", date: "" },
  ]);
  assert.match(assignFields(roster, { ...fields, name: "" }).error, /name column/i);
  assert.match(assignFields(roster, { ...fields, detail: "Old" }).error, /detail/i);
  assert.match(assignFields(parseRoster("Member,Team\nA,X\n ,Y"), fields).error, /row 3/i);
});

test("filenames stay flat, portable and unique even when a suffix already exists", () => {
  const files = designFilenames(["../Sam", "sam-2", "SAM", "C:\\Sam", "CON", "..", "Å", "A\u030a", "海".repeat(300)]);
  assert.deepEqual(files.slice(0, 8), [
    "Sam.png", "sam-2.png", "SAM-3.png", "C-Sam.png", "_CON.png", "design-6.png", "Å.png", "Å-2.png",
  ]);
  assert.ok(Buffer.byteLength(files[8]) <= 255);
});

test("blank lines cannot silently truncate a large batch", () => {
  const csv = "Name\n" + "Ada\n\n".repeat(500);
  assert.equal(parseRoster(csv).rows.length, 500);
  assert.match(parseRoster(csv + "Lola").error, /500 rows/);
});
