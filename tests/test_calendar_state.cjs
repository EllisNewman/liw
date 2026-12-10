const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const context = vm.createContext({});
for (const filename of ["calendar.js", "state.js"]) {
  const source = readFileSync(path.join(__dirname, "..", filename), "utf8");
  vm.runInContext(source, context, { filename });
}
const { calendar, normalizeState } = vm.runInContext("({ calendar: LIWCalendar, normalizeState: LIWState.normalizeState })", context);

function backup() {
  return {
    meta: { schemaVersion: 1 },
    settings: { birthDate: "2000-01-16", totalWeeks: 4356, colsPerRow: 66 },
    layers: [{
      id: "school",
      name: "教育",
      active: true,
      defaultColor: "#334455",
      ranges: [{ start: 1, end: 2, label: "区间", color: "#334455" }],
    }],
    annotations: [{
      id: "events",
      name: "事件",
      icon: "👩‍🚀",
      events: [{ week: 1, label: "旧备份事件", icon: "👩‍🚀" }],
    }],
  };
}

test("calendar days and exact dates round-trip across DST boundaries", () => {
  const birth = calendar.dayNumber("2024-03-03");
  const boundary = calendar.dayNumber("2024-03-10");
  assert.equal(calendar.weekIndex(birth, boundary), 1);
  assert.equal(calendar.dateString(calendar.weekStart(birth, 1)), "2024-03-10");
  assert.equal(calendar.weekIndex(birth, calendar.dayNumber("2024-03-17")), 2);
  assert.equal(calendar.dayNumber("2024-02-30"), null);
  assert.equal(calendar.dateString(calendar.dayNumber("2024-02-29")), "2024-02-29");
});

test("v1 week-only data is retained when the birth date changes", () => {
  const old = normalizeState(backup());
  const reopened = normalizeState(JSON.parse(JSON.stringify(old)));
  const updated = normalizeState({ ...reopened, settings: { ...reopened.settings, birthDate: "2000-01-23" } });
  assert.equal(updated.layers[0].ranges[0].start, 1);
  assert.equal(updated.layers[0].ranges[0].startDate, "");
  assert.equal(updated.annotations[0].events[0].week, 1);
  assert.equal(updated.annotations[0].events[0].date, "");
  assert.equal(updated.annotations[0].events[0].icon, "👩‍🚀");
});

test("date-only events and exact dates keep their dates and rebase their weeks", () => {
  const data = backup();
  data.annotations[0].events = [{ date: "2000-02-01", label: "精确事件" }];
  data.layers[0].ranges[0].startDate = "2000-01-30";
  data.layers[0].ranges[0].endDate = "2000-02-05";
  const first = normalizeState(data);
  assert.equal(first.annotations[0].events[0].week, 2);
  const reopened = JSON.parse(JSON.stringify(first));
  reopened.settings.birthDate = "2000-01-23";
  const rebased = normalizeState(reopened);
  assert.equal(rebased.annotations[0].events[0].date, "2000-02-01");
  assert.equal(rebased.annotations[0].events[0].week, 1);
  assert.equal(rebased.layers[0].ranges[0].startDate, "2000-01-30");
  assert.equal(rebased.layers[0].ranges[0].endDate, "2000-02-05");
  assert.equal(rebased.layers[0].ranges[0].start, 1);
});

test("reversed dates within one week are sorted without truncating them to the week start", () => {
  const data = backup();
  data.layers[0].ranges[0].startDate = "2000-01-20";
  data.layers[0].ranges[0].endDate = "2000-01-18";
  const [range] = normalizeState(data).layers[0].ranges;
  assert.equal(range.startDate, "2000-01-18");
  assert.equal(range.endDate, "2000-01-20");
  assert.equal(range.start, 0);
  assert.equal(range.end, 0);
});

test("empty lists survive normalization and malformed backups are rejected", () => {
  const data = backup();
  const empty = normalizeState({ ...data, layers: [], annotations: [] });
  assert.equal(empty.layers.length, 0);
  assert.equal(empty.annotations.length, 0);
  assert.throws(() => normalizeState({ ...data, layers: [null] }), /分类/);
  assert.throws(() => normalizeState({ ...data, annotations: undefined }), /列表/);
  assert.throws(() => normalizeState({ ...data, meta: { schemaVersion: 2 } }), /版本/);
  assert.throws(() => normalizeState({ ...data, settings: { ...data.settings, colsPerRow: 121 } }), /列数/);
  assert.throws(() => normalizeState({ ...data, settings: { ...data.settings, totalWeeks: 51 } }), /总周数/);
});

test("invalid, cleared, and pre-birth dates never fall back to week zero", () => {
  const data = backup();
  for (const date of ["2000-02-30", "2000-01-15", null]) {
    data.annotations[0].events[0].date = date;
    assert.throws(() => normalizeState(data), /记录日期/);
  }
  assert.throws(() => normalizeState({ ...data, settings: { ...data.settings, birthDate: "9999-01-01" } }), /出生日期/);
});

test("maximum estimated years translates to the supported week maximum", () => {
  assert.equal(calendar.yearsForWeeks(4357), 84);
  assert.equal(calendar.weeksForYears(85), 4420);
  assert.equal(calendar.weeksForYears(calendar.LIMITS.maxYears), calendar.LIMITS.maxWeeks);
});
