import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs/promises";
import vm from "node:vm";

import { buildContractBookingList, buildTodayContractPayload, buildAvailabilityPayload, extractContractNotes } from "../assets/js/campervan-calendar-data.js";

const now = new Date("2030-01-01T00:00:00Z");
const header = ["預約人姓名：Fixture Renter", "交車地點：Test Depot", "還車地點：Test Depot", "總租金：NT$12,000", "預約訂金：NT$2,000", "交車押金：NT$3,000"];
const zh = "營地代墊款 NT$321；另計，不含於租金／訂金／押金；還車 12:00–14:00。";
const en = "Campsite reimbursement NT$321, charged separately; return window 12:00–14:00.";
function calendar(lines, id = "fixture-rental") {
  return [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT",
    "X-JOYFOREST-TAG:rv",
    "UID:" + id,
    "DTSTART;VALUE=DATE:20300102",
    "DTEND;VALUE=DATE:20300105",
    "SUMMARY:露營車 Fixture Booking",
    "DESCRIPTION:" + lines.join("\\n"),
    "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");
}
const eventWithoutNotes = calendar(header);
const eventWithNotes = calendar([
  "【合約備註】" + zh,
  "【合約備註英文】" + en,
  "私人工作備忘：不得寫入合約",
  ...header,
]);
const contract = (ics) => buildContractBookingList(ics, now, {includePast:true})[0];

test("only explicit bilingual calendar lines are guest-facing notes", () => {
  const notes = extractContractNotes("【合約備註】" + zh + "\n其他備註：private\n【合約備註英文】" + en);
  assert.deepEqual(notes.notes, { customerSpecialNote: zh, customerSpecialNoteEn: en });
  assert.equal(notes.description, "其他備註：private");
  assert.equal(contract(eventWithNotes).draft.customerSpecialNote, zh);
  assert.equal(contract(eventWithNotes).draft.customerSpecialNoteEn, en);
  assert.equal(JSON.stringify(contract(eventWithNotes).draft).includes("私人工作備忘"), false);
});

test("calendar note text cannot replace deposit, rent, locations or rental times", () => {
  const clean = contract(eventWithoutNotes).draft;
  const noted = contract(eventWithNotes).draft;
  const {customerSpecialNote,customerSpecialNoteEn,...unchanged} = noted;
  assert.deepEqual(unchanged, clean);
  const confusing = calendar(["【合約備註】總租金：NT$9,999；預約訂金：NT$9,999；還車地點：Wrong Place 09:00–10:00", ...header]);
  const parsed = contract(confusing).draft;
  assert.equal(parsed.rentalFee, clean.rentalFee);
  assert.equal(parsed.reservationDeposit, clean.reservationDeposit);
  assert.equal(parsed.returnLocation, clean.returnLocation);
  assert.equal(parsed.rentalStartTime, clean.rentalStartTime);
  assert.equal(parsed.rentalEndTime, clean.rentalEndTime);
  assert.equal(Number(noted.rentalFee.replace(/\D/g,"")) - Number(noted.reservationDeposit.replace(/\D/g,"")) + Number(noted.securityDeposit.replace(/\D/g,"")), 13000);
});

test("old events and unmarked private text do not gain note fields", () => {
  const d = contract(calendar([...header, "【另計備註】legacy private note", "Campsite reimbursement: unmarked"])).draft;
  assert.equal("customerSpecialNote" in d, false);
  assert.equal("customerSpecialNoteEn" in d, false);
  assert.deepEqual(extractContractNotes("【合約備註】\n【合約備註英文】").notes, {});
});

test("date selection and availability remain unchanged for bilingual reimbursement notes", () => {
  const baseline = buildAvailabilityPayload(eventWithoutNotes, now);
  assert.deepEqual(buildAvailabilityPayload(eventWithNotes, now), baseline);
  assert.equal(buildTodayContractPayload(eventWithNotes, now).draft.customerSpecialNoteEn, en);
  assert.equal(buildTodayContractPayload(eventWithNotes, now).rentalStartDate, buildTodayContractPayload(eventWithoutNotes, now).rentalStartDate);
});

test("existing short-link code resolves the same event and protection settings after notes are added", async () => {
  const links = await fs.readFile(new URL("../assets/js/contract-short-link.js", import.meta.url), "utf8");
  const context = { window: {}, TextEncoder, TextDecoder };
  vm.runInNewContext(links, context);
  const { shortBookingId, shortContractCode, resolveShortContract } = context.window.JoyForestContractLinks;
  const clean = buildContractBookingList(eventWithoutNotes, now);
  const noted = buildContractBookingList(eventWithNotes, now);
  assert.equal(clean[0].id, noted[0].id);
  const settings = { cabinProtectionStatus: "included", businessLossWaiverStatus: "none" };
  const code = shortContractCode(clean[0].id, settings);
  assert.equal(shortContractCode(noted[0].id, settings), code);
  const resolved = resolveShortContract(noted, code);
  assert.equal(resolved.settings.cabinProtectionStatus, "included");
  assert.equal(resolved.settings.businessLossWaiverStatus, "none");
  assert.equal(resolved.booking.draft.customerSpecialNoteEn, en);
  assert.equal(resolveShortContract(noted, shortBookingId(noted[0].id)).booking.draft.customerSpecialNote, zh);
});

test("actual Chinese and English signing/PDF contract models include the correct separate note", async () => {
  const source = await fs.readFile(new URL("../assets/js/e-sign-contract.js", import.meta.url), "utf8");
  const start = source.indexOf("  function contractPageModels(data) {");
  const end = source.indexOf("  function drawContractParagraph", start);
  assert.ok(start >= 0 && end > start);
  const models = source.slice(start, end);
  const fn = new Function("IS_EN", "data", 'const moneyNumber = (value) => Number(String(value || "").replace(/[^\\d]/g, ""));\n' + models + "\nreturn localizedContractPageModels(data);");
  const data = contract(eventWithNotes).draft;
  for (const [isEn, note, other, heading] of [[false, zh, en, "本次特殊約定"], [true, en, zh, "Special Terms for This Rental"]]) {
    const sections = fn(isEn,data).filter(m=>m.partId==="contract-cabin").flatMap(m=>m.sections);
    const special = sections.find(s=>s.heading===heading);
    assert.ok(special, heading);
    assert.equal(special.paragraphs.includes(note), true);
    assert.equal(special.paragraphs.includes(other), false);
    assert.equal(JSON.stringify(sections).includes("私人工作備忘"), false);
    const oldSections = fn(isEn,contract(eventWithoutNotes).draft).filter(m=>m.partId==="contract-cabin").flatMap(m=>m.sections);
    assert.equal(oldSections.some(s=>s.heading===heading), false);
  }
  assert.match(source,/localizedContractPageModels\(data\)\.filter\(\(model\) => model\.partId === partId\)/);
  assert.match(source,/section\.paragraphs\.forEach\(\(paragraph\) => \{/);
});
