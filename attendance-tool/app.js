const sourceInput = document.getElementById("sourceFile");
const patchInput = document.getElementById("patchFile");
const monthlyInput = document.getElementById("monthlyFile");
const generateBtn = document.getElementById("generateBtn");
const clearLogBtn = document.getElementById("clearLogBtn");
const runtimeStatus = document.getElementById("runtimeStatus");
const logList = document.getElementById("logList");
const summaryGrid = document.getElementById("summaryGrid");

const COLUMN_COUNT = 67;
const DATA_START_ROW = 5;
const TEMPLATE_LAST_ROW = 807;
const DAY_COLUMN_OFFSET = 35;

function log(message, type = "info") {
  const item = document.createElement("li");
  item.textContent = message;
  if (type === "error") item.className = "error";
  logList.appendChild(item);
  logList.scrollTop = logList.scrollHeight;
}

function setStatus(text) {
  runtimeStatus.textContent = text;
}

function setSummary(values) {
  const cells = [...summaryGrid.querySelectorAll("strong")];
  cells[0].textContent = values.sourceRows ?? "-";
  cells[1].textContent = values.people ?? "-";
  cells[2].textContent = values.duplicates ?? "-";
  cells[3].textContent = values.output ?? "-";
}

function normalizeName(value) {
  return String(value ?? "")
    .trim()
    .replace(/（已离职）|\(已离职\)|（离职）|\(离职\)/g, "")
    .trim();
}

function toNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const parsed = Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(parsed) ? parsed : 0;
}

function cellText(row, col) {
  const cell = row.getCell(col);
  const value = cell.value;
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return formatDateTime(value);
  if (typeof value === "number" && value > 0 && value < 1) return minutesToClock(Math.round(value * 24 * 60));
  if (typeof value === "object") {
    if (value.richText) return value.richText.map((part) => part.text || "").join("").trim();
    if (value.text) return String(value.text).trim();
    if (value.result !== undefined) return String(value.result ?? "").trim();
    if (value.hyperlink && value.text) return String(value.text).trim();
  }
  return String(cell.text || value).trim();
}

function formatDateTime(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function minutesToClock(total) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function dayNumber(dateText) {
  const text = String(dateText || "");
  const dateMatch = text.match(/(?:20)?\d{2}-(\d{2})-(\d{2})/);
  if (dateMatch) return Number(dateMatch[2]);
  return 0;
}

function monthNumber(dateText) {
  const text = String(dateText || "");
  const dateMatch = text.match(/(?:20)?\d{2}-(\d{2})-\d{2}/);
  if (dateMatch) return Number(dateMatch[1]);
  const monthMatch = text.match(/(\d{1,2})月/);
  if (monthMatch) return Number(monthMatch[1]);
  return 0;
}

function blankZero(value) {
  return Math.abs(Number(value || 0)) < 0.0000001 ? null : round(value);
}

function round(value) {
  return Math.round(Number(value || 0) * 1000) / 1000;
}

function clockText(inTime, outTime) {
  return `(${inTime || "-"},${outTime || "-"})`;
}

function parseClockMinutes(value) {
  const match = String(value || "").match(/(\d{1,2}):(\d{2})/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function scheduledEndMinutes(shift) {
  const matches = [...String(shift || "").matchAll(/(\d{1,2}):(\d{2})/g)];
  if (matches.length < 2) return 18 * 60;
  const last = matches[matches.length - 1];
  return Number(last[1]) * 60 + Number(last[2]);
}

function hasAnyPunch(row) {
  return Boolean(row.in1 || row.out1 || row.in2 || row.out2 || row.in3 || row.out3);
}

function attendanceResultText(row) {
  return `${row.in1r || ""}${row.in2r || ""}${row.in3r || ""}`;
}

function hasAttendanceResult(row) {
  return /出差|外勤|外出/.test(attendanceResultText(row));
}

function hasLeaveResult(row) {
  return /请假/.test(attendanceResultText(row));
}

function isAnnualLeave(row) {
  return /年假/.test(`${attendanceResultText(row)}${row.approval || ""}`) || row.annualD > 0 || row.annualJanD > 0;
}

function countsAsAttendance(row) {
  if (hasLeaveResult(row)) return isAnnualLeave(row);
  return hasAnyPunch(row) || hasAttendanceResult(row);
}

function hasAnyAttendanceData(row) {
  return hasAnyPunch(row)
    || hasAttendanceResult(row)
    || hasLeaveResult(row)
    || Boolean(row.shift)
    || Boolean(row.approval)
    || row.att > 0
    || row.rest > 0
    || row.absentDays > 0
    || row.personalH > 0
    || row.sickD > 0
    || row.annualD > 0
    || row.compD > 0;
}

function departmentSuffix(department) {
  const parts = String(department || "")
    .split("-")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return "未";
  let segment = parts[0];
  if (parts.length > 1 && /中心$/.test(segment)) segment = parts[1];
  return segment ? segment.slice(0, 1) : "未";
}

function adjustedPersonalLeaveHours(approval, sourceHours) {
  const hours = toNumber(sourceHours);
  if (hours <= 0) return 0;
  const text = String(approval || "");
  if (/事假\d{2}-\d{2}\s+09:00到\d{2}-\d{2}\s+12:30/.test(text)) return 4;
  return Math.ceil(hours);
}

function isOvertimeCappedDepartment(department) {
  return /质检|开发|技术/.test(String(department || ""));
}

function calculateLateDonation(person) {
  const events = [...person.lateEvents].sort((a, b) => a.day - b.day);
  let chargeableMinutes = 0;
  let fourthAndLaterMinutes = 0;

  events.forEach((event, index) => {
    const isFirstThree = index < 3;
    const inMinutes = parseClockMinutes(event.inTime);
    const outMinutes = parseClockMinutes(event.outTime);
    const endMinutes = scheduledEndMinutes(event.shift);
    const beforeOrAt920 = inMinutes !== null && inMinutes <= 9 * 60 + 20;
    const extended = outMinutes !== null && outMinutes >= endMinutes + event.min;

    if (isFirstThree && beforeOrAt920 && extended) return;
    chargeableMinutes += event.min;
    if (!isFirstThree) fourthAndLaterMinutes += event.min;
  });

  return {
    chargeableMinutes,
    fourthAndLaterMinutes,
    amount: chargeableMinutes > 60 ? chargeableMinutes * 2 : chargeableMinutes,
  };
}

function calculateMissingCardDonation(missingCards, patchedCards) {
  const firstThree = Math.min(missingCards, 3);
  const unpatchedFirstThree = Math.max(0, firstThree - Math.min(patchedCards, 3));
  const fourth = missingCards >= 4 ? 1 : 0;
  const fifthAndLater = Math.max(0, missingCards - 4);
  return unpatchedFirstThree * 50 + fourth * 50 + fifthAndLater * 100;
}

function calculateMonthlyMissingCardDonation(missingCards) {
  const count = Math.max(0, toNumber(missingCards));
  if (count <= 0) return 0;
  return 50 + Math.max(0, count - 1) * 100;
}

function hasFullAttendance(person, dingtalkAttendance, actualAttendanceTotal, patchedCards) {
  return dingtalkAttendance > 0
    && actualAttendanceTotal >= dingtalkAttendance
    && person.personalH < 1
    && person.sickD * 8 < 1
    && person.lateCnt < 1
    && person.lateMin < 1
    && person.fourthLateMin < 1
    && person.inMiss < 1
    && person.outMiss < 1
    && patchedCards <= 1
    && person.status !== "试用";
}

function fullAttendanceDisplay(person, hasFull) {
  if (!hasFull) return 0;
  const title = String(person.title || "");
  const isManagerAssistantOnly = /经理助理/.test(title) && !/总经理助理/.test(title);
  return !isManagerAssistantOnly && /总经理助理|经理|总监/.test(title) ? "有" : 100;
}

function buildDayText(row) {
  const clock = clockText(row.in1, row.out1);
  const hasIn = Boolean(row.in1 || row.in2 || row.in3);
  const hasOut = Boolean(row.out1 || row.out2 || row.out3);
  const hasAttendanceByResult = hasAttendanceResult(row);
  const hasLeaveByResult = hasLeaveResult(row);
  const annualLeave = isAnnualLeave(row);
  const isRest = row.rest > 0 || row.shift.includes("休息");

  if (hasLeaveByResult && !annualLeave) {
    return `${row.approval || row.in1r || row.in2r || row.in3r || "请假"}\n${clock}`;
  }

  if (!hasIn && !hasOut && !hasAttendanceByResult && !(hasLeaveByResult && annualLeave)) {
    if (isRest) return `休息\n(-)`;
    if (row.approval) return `${row.approval}\n(-)`;
    if (row.absentDays > 0) return `旷工\n(-)`;
    return `未出勤\n(-)`;
  }

  if (hasLeaveByResult && annualLeave && !hasIn && !hasOut) {
    return `${row.approval || row.in1r || row.in2r || row.in3r || "年假"}\n(-)`;
  }

  if (hasAttendanceByResult && !hasIn && !hasOut) {
    const resultText = row.in1r || row.in2r || row.in3r || "正常出勤";
    return `${resultText}\n(-)`;
  }

  if (hasIn && !hasOut) {
    return `下班缺卡\n${clock}`;
  }

  if (!hasIn && hasOut) {
    return `上班缺卡\n${clock}`;
  }

  if (row.absentDays > 0) return `旷工\n(-)`;
  if (row.approval) {
    let prefix = row.approval;
    if ((row.in1r === "正常" || row.in1r === "") && (row.out1r === "正常" || row.out1r === "") && row.att > 0) {
      prefix = `正常,${row.approval}`;
    }
    return `${prefix}\n${clock}`;
  }
  if (row.lateMin > 0) return `上班迟到${Math.round(row.lateMin)}分钟\n${clock}`;
  if (row.earlyMin > 0) return `下班早退${Math.round(row.earlyMin)}分钟\n${clock}`;
  if (row.inMiss > 0 || row.in1r.includes("缺卡")) return `上班缺卡\n${clock}`;
  if (row.outMiss > 0 || row.out1r.includes("缺卡")) return `下班缺卡\n${clock}`;
  if (row.att > 0) return `正常\n${clock}`;
  if (isRest) return `休息\n(-)`;
  return null;
}

function createPerson(key, userId, rawName, baseName, dept, title, group) {
  return {
    key,
    userId,
    baseName,
    rawName,
    displayName: baseName,
    dept,
    title,
    group,
    status: /离职/.test(rawName) ? "离职" : "在职",
    rows: 0,
    scheduledNoHoliday: 0,
    holidayDays: 0,
    att: 0,
    rest: 0,
    work: 0,
    lateCnt: 0,
    lateMin: 0,
    severeCnt: 0,
    severeMin: 0,
    absentLateDays: 0,
    earlyCnt: 0,
    earlyMin: 0,
    inMiss: 0,
    outMiss: 0,
    absentDays: 0,
    absentNonHoliday: 0,
    trip: 0,
    out: 0,
    personalH: 0,
    compD: 0,
    sickD: 0,
    annualD: 0,
    maternityD: 0,
    paternityD: 0,
    marriageD: 0,
    lactationH: 0,
    bereavementD: 0,
    prenatalD: 0,
    annualJanD: 0,
    otTotal: 0,
    patchedCards: 0,
    usesMonthlySummary: false,
    monthlyDingTalkAttendance: null,
    daily: new Map(),
    lateEvents: [],
    fourthLateMin: 0,
  };
}

async function loadWorkbookFromFile(file) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  return workbook;
}

async function loadTemplateWorkbook() {
  const response = await fetch("./template.xlsx", { cache: "no-store" });
  if (!response.ok) throw new Error("模板文件加载失败");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await response.arrayBuffer());
  return workbook;
}

function parseSourceWorkbook(workbook) {
  const worksheet = workbook.getWorksheet("每日统计") || workbook.worksheets[0];
  if (!worksheet) throw new Error("没有找到工作表");
  const nameHeader = cellText(worksheet.getRow(3), 1);
  const dateHeader = cellText(worksheet.getRow(3), 7);
  if (nameHeader !== "姓名" || dateHeader !== "日期") throw new Error("源表格式不匹配：第3行应包含“姓名”和“日期”表头");

  const persons = new Map();
  const baseRows = new Map();
  let sourceRows = 0;
  let sourceMonth = 0;

  for (let r = DATA_START_ROW; r <= worksheet.rowCount; r += 1) {
    const rowObj = worksheet.getRow(r);
    const rawName = cellText(rowObj, 1);
    if (!rawName) continue;
    sourceRows += 1;

    const baseName = normalizeName(rawName);
    const dept = cellText(rowObj, 3);
    const userId = cellText(rowObj, 6);
    const personKey = userId ? `uid:${userId}` : `name:${baseName}|dept:${dept}|row:${r}`;
    baseRows.set(baseName, (baseRows.get(baseName) || 0) + 1);

    if (!persons.has(personKey)) {
      persons.set(personKey, createPerson(
        personKey,
        userId,
        rawName,
        baseName,
        dept,
        cellText(rowObj, 5),
        cellText(rowObj, 2),
      ));
    }

    const person = persons.get(personKey);
    const dateText = cellText(rowObj, 7);
    const day = dayNumber(dateText);
    if (!sourceMonth) sourceMonth = monthNumber(dateText);
    const daily = {
      day,
      shift: cellText(rowObj, 9),
      in1: cellText(rowObj, 10),
      in1r: cellText(rowObj, 11),
      out1: cellText(rowObj, 12),
      out1r: cellText(rowObj, 13),
      in2: cellText(rowObj, 14),
      in2r: cellText(rowObj, 15),
      out2: cellText(rowObj, 16),
      out2r: cellText(rowObj, 17),
      in3: cellText(rowObj, 18),
      in3r: cellText(rowObj, 19),
      out3: cellText(rowObj, 20),
      out3r: cellText(rowObj, 21),
      approval: cellText(rowObj, 22),
      att: toNumber(cellText(rowObj, 23)),
      rest: toNumber(cellText(rowObj, 24)),
      work: toNumber(cellText(rowObj, 25)),
      lateCnt: toNumber(cellText(rowObj, 26)),
      lateMin: toNumber(cellText(rowObj, 27)),
      severeCnt: toNumber(cellText(rowObj, 28)),
      severeMin: toNumber(cellText(rowObj, 29)),
      absentLateDays: toNumber(cellText(rowObj, 30)),
      earlyCnt: toNumber(cellText(rowObj, 31)),
      earlyMin: toNumber(cellText(rowObj, 32)),
      inMiss: toNumber(cellText(rowObj, 33)),
      outMiss: toNumber(cellText(rowObj, 34)),
      absentDays: toNumber(cellText(rowObj, 35)),
      trip: toNumber(cellText(rowObj, 36)),
      out: toNumber(cellText(rowObj, 37)),
      personalH: toNumber(cellText(rowObj, 38)),
      compD: toNumber(cellText(rowObj, 39)),
      sickD: toNumber(cellText(rowObj, 40)),
      annualD: toNumber(cellText(rowObj, 41)),
      maternityD: toNumber(cellText(rowObj, 42)),
      paternityD: toNumber(cellText(rowObj, 43)),
      marriageD: toNumber(cellText(rowObj, 44)),
      lactationH: toNumber(cellText(rowObj, 45)),
      bereavementD: toNumber(cellText(rowObj, 46)),
      prenatalD: toNumber(cellText(rowObj, 47)),
      annualJanD: toNumber(cellText(rowObj, 48)),
      otTotal: toNumber(cellText(rowObj, 49)),
    };
    daily.attByPunch = countsAsAttendance(daily) ? 1 : 0;
    daily.personalH = adjustedPersonalLeaveHours(daily.approval, daily.personalH);
    if (daily.approval.includes("补卡申请")) {
      const matches = daily.approval.match(/补卡申请/g);
      person.patchedCards += Math.max(1, matches ? matches.length : 0);
    }

    person.rows += 1;
    if (day === 1 && hasAnyAttendanceData(daily)) {
      person.holidayDays += 1;
    } else if (day !== 1 && hasAnyAttendanceData(daily) && (!daily.shift.includes("休息") || daily.attByPunch > 0 || daily.absentDays > 0 || daily.personalH > 0 || daily.sickD > 0 || daily.annualD > 0 || daily.compD > 0)) {
      person.scheduledNoHoliday += 1;
    }

    person.att += daily.attByPunch;
    person.rest += daily.rest;
    person.work += daily.work;
    person.lateCnt += daily.lateCnt;
    person.lateMin += daily.lateMin;
    person.severeCnt += daily.severeCnt;
    person.severeMin += daily.severeMin;
    person.absentLateDays += daily.absentLateDays;
    person.earlyCnt += daily.earlyCnt;
    person.earlyMin += daily.earlyMin;
    person.inMiss += daily.inMiss;
    person.outMiss += daily.outMiss;
    person.absentDays += daily.absentDays;
    if (day !== 1) person.absentNonHoliday += daily.absentDays;
    person.trip += daily.trip;
    person.out += daily.out;
    person.personalH += daily.personalH;
    person.compD += daily.compD;
    person.sickD += daily.sickD;
    person.annualD += daily.annualD;
    person.maternityD += daily.maternityD;
    person.paternityD += daily.paternityD;
    person.marriageD += daily.marriageD;
    person.lactationH += daily.lactationH;
    person.bereavementD += daily.bereavementD;
    person.prenatalD += daily.prenatalD;
    person.annualJanD += daily.annualJanD;
    person.otTotal += daily.otTotal;
    if (daily.lateMin > 0) {
      person.lateEvents.push({
        day,
        min: daily.lateMin,
        inTime: daily.in1,
        outTime: daily.out1,
        shift: daily.shift,
      });
    }
    if (day >= 1 && day <= 31) person.daily.set(day, buildDayText(daily));
  }

  for (const person of persons.values()) {
    const sorted = person.lateEvents.sort((a, b) => a.day - b.day);
    person.fourthLateMin = sorted.slice(3).reduce((sum, event) => sum + event.min, 0);
  }

  return { persons, baseRows, sourceRows, monthNumber: sourceMonth || 1 };
}

function applyDuplicateRule(persons, baseRows) {
  const byBase = new Map();
  for (const person of persons.values()) {
    if (!byBase.has(person.baseName)) byBase.set(person.baseName, []);
    byBase.get(person.baseName).push(person);
  }

  const records = [];
  for (const [baseName, group] of byBase.entries()) {
    if (group.length <= 1 && (baseRows.get(baseName) || 0) <= 31) continue;
    const list = group.sort((a, b) => `${a.dept}${a.userId}`.localeCompare(`${b.dept}${b.userId}`, "zh-Hans-CN"));
    const suffixCounts = new Map();
    for (const person of list) {
      person.suffixChar = departmentSuffix(person.dept);
      suffixCounts.set(person.suffixChar, (suffixCounts.get(person.suffixChar) || 0) + 1);
    }
    const useDepartmentChar = [...suffixCounts.values()].every((count) => count === 1);
    list.forEach((person, index) => {
      const rule = useDepartmentChar ? "部门首字" : "数字递增";
      person.displayName = useDepartmentChar ? `${baseName}（${person.suffixChar}）` : `${baseName}（${index + 1}）`;
      records.push({
        baseName,
        displayName: person.displayName,
        dept: person.dept,
        userId: person.userId,
        rows: person.rows,
        rule,
      });
    });
  }
  return records;
}

function parsePatchWorkbook(workbook) {
  const patchByUid = new Map();
  const patchByName = new Map();
  if (!workbook) return { patchByUid, patchByName };
  const worksheet = workbook.worksheets[0];
  if (!worksheet) return { patchByUid, patchByName };

  for (let r = 2; r <= worksheet.rowCount; r += 1) {
    const row = worksheet.getRow(r);
    const result = cellText(row, 6);
    const uid = cellText(row, 11);
    const name = normalizeName(cellText(row, 12));
    const patchTime = cellText(row, 18);
    if (result !== "同意" || !String(patchTime).startsWith("2026-01-")) continue;
    if (uid) patchByUid.set(uid, (patchByUid.get(uid) || 0) + 1);
    if (name) patchByName.set(name, (patchByName.get(name) || 0) + 1);
  }
  return { patchByUid, patchByName };
}

function addMonthlySummary(map, key, summary) {
  if (!key) return;
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(summary);
}

function parseMonthlyWorkbook(workbook) {
  const monthlyByUid = new Map();
  const monthlyByNameDept = new Map();
  const monthlyByName = new Map();
  if (!workbook) return { monthlyByUid, monthlyByNameDept, monthlyByName, rows: 0 };
  const worksheet = workbook.getWorksheet("月度汇总") || workbook.worksheets[0];
  if (!worksheet) return { monthlyByUid, monthlyByNameDept, monthlyByName, rows: 0 };
  const nameHeader = cellText(worksheet.getRow(3), 1);
  const userHeader = cellText(worksheet.getRow(3), 6);
  if (nameHeader !== "姓名" || userHeader !== "UserId") throw new Error("月度汇总表格式不匹配：第 3 行应包含“姓名”和“UserId”表头");

  let rows = 0;
  for (let r = 5; r <= worksheet.rowCount; r += 1) {
    const row = worksheet.getRow(r);
    const rawName = cellText(row, 1);
    if (!rawName) continue;
    const baseName = normalizeName(rawName);
    const dept = cellText(row, 3);
    const userId = cellText(row, 6);
    const summary = {
      baseName,
      dept,
      userId,
      dingTalkAttendance: toNumber(cellText(row, 7)),
      lateCnt: toNumber(cellText(row, 10)),
      lateMin: toNumber(cellText(row, 11)),
      earlyCnt: toNumber(cellText(row, 15)),
      earlyMin: toNumber(cellText(row, 16)),
      inMiss: toNumber(cellText(row, 17)),
      outMiss: toNumber(cellText(row, 18)),
    };
    rows += 1;
    if (userId) monthlyByUid.set(userId, summary);
    addMonthlySummary(monthlyByNameDept, `${baseName}|${dept}`, summary);
    addMonthlySummary(monthlyByName, baseName, summary);
  }
  return { monthlyByUid, monthlyByNameDept, monthlyByName, rows };
}

function uniqueMonthlySummary(map, key) {
  const list = map.get(key) || [];
  return list.length === 1 ? list[0] : null;
}

function findMonthlySummary(person, monthlyMaps) {
  if (!monthlyMaps) return null;
  if (person.userId && monthlyMaps.monthlyByUid.has(person.userId)) return monthlyMaps.monthlyByUid.get(person.userId);
  return uniqueMonthlySummary(monthlyMaps.monthlyByNameDept, `${person.baseName}|${person.dept}`)
    || uniqueMonthlySummary(monthlyMaps.monthlyByName, person.baseName);
}

function applyMonthlySummaries(people, monthlyMaps) {
  if (!monthlyMaps) return 0;
  let matched = 0;
  people.forEach((person) => {
    const summary = findMonthlySummary(person, monthlyMaps);
    if (!summary) return;
    person.lateCnt = summary.lateCnt;
    person.lateMin = summary.lateMin;
    person.earlyCnt = summary.earlyCnt;
    person.earlyMin = summary.earlyMin;
    person.inMiss = summary.inMiss;
    person.outMiss = summary.outMiss;
    person.usesMonthlySummary = true;
    person.monthlyDingTalkAttendance = summary.dingTalkAttendance;
    matched += 1;
  });
  return matched;
}

function removeWorksheetIfExists(workbook, name) {
  const worksheet = workbook.getWorksheet(name);
  if (worksheet) workbook.removeWorksheet(worksheet.id);
}

function fillTemplate(workbook, people, duplicateRecords, patchMaps, sourceMonth = 1) {
  const worksheet = workbook.getWorksheet("1月考勤汇总");
  if (!worksheet) throw new Error("模板中没有找到“1月考勤汇总”工作表");
  if (people.length > TEMPLATE_LAST_ROW - 4) throw new Error(`源数据人数 ${people.length} 超过模板可容纳行数`);
  worksheet.getCell(2, 1).value = `${sourceMonth}月考勤统计表`;
  worksheet.getCell(3, 7).value = `${sourceMonth}月应出勤天数`;

  for (let r = DATA_START_ROW; r <= TEMPLATE_LAST_ROW; r += 1) {
    const row = worksheet.getRow(r);
    for (let c = 1; c <= COLUMN_COUNT; c += 1) row.getCell(c).value = null;
  }

  people.forEach((person, index) => {
    const row = worksheet.getRow(DATA_START_ROW + index);
    const patchFromSheet = person.userId && patchMaps.patchByUid.has(person.userId)
      ? patchMaps.patchByUid.get(person.userId)
      : patchMaps.patchByName.get(person.baseName) || 0;
    const patch = Math.max(person.patchedCards, patchFromSheet);
    const attendanceDays = person.att;
    const legalHoliday = person.holidayDays > 0 ? 1 : 0;
    const requiredAttendance = attendanceDays + legalHoliday;
    const sickHours = person.sickD * 8;
    const leaveDeductDays = (person.personalH + sickHours) / 8;
    const lateDonation = calculateLateDonation(person);
    const fourthLate = lateDonation.fourthAndLaterMinutes;
    const lateDonate = lateDonation.amount;
    const missingCards = person.inMiss + person.outMiss;
    const missingDonate = person.usesMonthlySummary
      ? calculateMonthlyMissingCardDonation(missingCards)
      : calculateMissingCardDonation(missingCards, patch);
    const rawDingTalkAttendance = person.monthlyDingTalkAttendance ?? person.att;
    const exportedAttendance = isOvertimeCappedDepartment(person.dept) && person.otTotal > 0 && rawDingTalkAttendance > requiredAttendance
      ? requiredAttendance
      : rawDingTalkAttendance;
    const actualAttendanceTotal = requiredAttendance - leaveDeductDays;
    const hasFull = hasFullAttendance(person, exportedAttendance, actualAttendanceTotal, patch);

    const values = [
      index + 1,
      person.displayName,
      person.dept,
      person.status,
      null,
      null,
      null,
      blankZero(exportedAttendance),
      blankZero(leaveDeductDays),
      blankZero(actualAttendanceTotal),
      blankZero(person.lateCnt),
      blankZero(person.lateMin),
      blankZero(fourthLate),
      blankZero(person.earlyCnt),
      blankZero(person.earlyMin),
      blankZero(person.inMiss),
      blankZero(person.outMiss),
      blankZero(patch),
      blankZero(person.trip),
      blankZero(person.personalH),
      blankZero(person.compD),
      blankZero(sickHours),
      blankZero(person.annualD),
      blankZero(person.maternityD),
      blankZero(person.paternityD),
      blankZero(person.marriageD),
      blankZero(person.lactationH),
      blankZero(person.bereavementD),
      blankZero(person.prenatalD),
      blankZero(person.annualJanD),
      blankZero(person.otTotal),
      fullAttendanceDisplay(person, hasFull),
      blankZero(lateDonate),
      blankZero(missingDonate),
      blankZero(lateDonate + missingDonate),
      null,
    ];

    values.forEach((value, i) => {
      row.getCell(i + 1).value = value;
    });
    for (let day = 1; day <= 31; day += 1) {
      row.getCell(DAY_COLUMN_OFFSET + day + 1).value = person.daily.get(day) || null;
    }
    row.eachCell((cell) => {
      cell.alignment = { ...cell.alignment, wrapText: true, vertical: "middle" };
    });
  });

  removeWorksheetIfExists(workbook, "重名处理");
  const duplicateSheet = workbook.addWorksheet("重名处理");
  duplicateSheet.addRow(["原姓名", "展示姓名", "部门", "UserId", "记录数", "规则"]);
  duplicateRecords.forEach((record) => {
    duplicateSheet.addRow([record.baseName, record.displayName, record.dept, record.userId, record.rows, record.rule]);
  });
  duplicateSheet.getRow(1).font = { bold: true };
  duplicateSheet.getColumn(4).numFmt = "@";
  duplicateSheet.columns.forEach((column) => {
    column.width = Math.min(38, Math.max(10, ...column.values.map((value) => String(value || "").length + 2)));
  });

  worksheet.views = [{ state: "frozen", xSplit: 1, ySplit: 4, topLeftCell: "B5" }];
  return workbook;
}

async function downloadWorkbook(workbook, filename) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

async function generate() {
  if (!sourceInput.files[0]) return;
  generateBtn.disabled = true;
  setStatus("处理中");
  setSummary({});
  log("读取每日统计表");

  try {
    const sourceWorkbook = await loadWorkbookFromFile(sourceInput.files[0]);
    const parsed = parseSourceWorkbook(sourceWorkbook);
    log(`识别源记录 ${parsed.sourceRows.toLocaleString("zh-CN")} 条`);

    log("处理重名规则");
    const duplicateRecords = applyDuplicateRule(parsed.persons, parsed.baseRows);
    const people = [...parsed.persons.values()].sort((a, b) => `${a.dept}${a.displayName}${a.userId}`.localeCompare(`${b.dept}${b.displayName}${b.userId}`, "zh-Hans-CN"));
    const duplicateDisplayNames = new Set(duplicateRecords.map((record) => record.displayName));
    log(`生成员工 ${people.length.toLocaleString("zh-CN")} 人，重名处理 ${duplicateDisplayNames.size} 人`);

    let patchMaps = { patchByUid: new Map(), patchByName: new Map() };
    if (patchInput.files[0]) {
      log("读取补卡申请表");
      patchMaps = parsePatchWorkbook(await loadWorkbookFromFile(patchInput.files[0]));
    } else {
      log("未上传补卡申请表，仅使用每日统计表内的关联审批单识别补卡");
    }

    let monthlyMaps = null;
    if (monthlyInput.files[0]) {
      log("读取月度汇总表，校准迟到、早退和缺卡数据");
      monthlyMaps = parseMonthlyWorkbook(await loadWorkbookFromFile(monthlyInput.files[0]));
      const monthlyMatched = applyMonthlySummaries(people, monthlyMaps);
      log(`月度汇总表识别 ${monthlyMaps.rows.toLocaleString("zh-CN")} 人，已校准 ${monthlyMatched.toLocaleString("zh-CN")} 人`);
    } else {
      log("未上传月度汇总表，迟到、早退和缺卡数据使用每日统计表汇总");
    }
    log("使用每日统计表、补卡申请表和月度汇总表计算全勤、乐捐和加班");

    log("加载模板并写入数据");
    const templateWorkbook = await loadTemplateWorkbook();
    fillTemplate(templateWorkbook, people, duplicateRecords, patchMaps, parsed.monthNumber);

    const outputName = "考勤汇总表-生成.xlsx";
    log("生成下载文件");
    await downloadWorkbook(templateWorkbook, outputName);
    setSummary({
      sourceRows: parsed.sourceRows.toLocaleString("zh-CN"),
      people: people.length.toLocaleString("zh-CN"),
      duplicates: duplicateDisplayNames.size.toLocaleString("zh-CN"),
      output: "已下载",
    });
    setStatus("完成");
    log(`已生成 ${outputName}`);
  } catch (error) {
    console.error(error);
    setStatus("出错");
    log(error.message || String(error), "error");
  } finally {
    generateBtn.disabled = !sourceInput.files[0];
  }
}

sourceInput.addEventListener("change", () => {
  generateBtn.disabled = !sourceInput.files[0];
  if (sourceInput.files[0]) log(`已选择：${sourceInput.files[0].name}`);
});
patchInput.addEventListener("change", () => {
  if (patchInput.files[0]) log(`已选择补卡表：${patchInput.files[0].name}`);
});
monthlyInput.addEventListener("change", () => {
  if (monthlyInput.files[0]) log(`已选择月度汇总表：${monthlyInput.files[0].name}`);
});
generateBtn.addEventListener("click", generate);
clearLogBtn.addEventListener("click", () => {
  logList.innerHTML = "";
});

window.__attendanceTool = {
  normalizeName,
  departmentSuffix,
  dayNumber,
  monthNumber,
  parseSourceWorkbook,
  applyDuplicateRule,
  parsePatchWorkbook,
  parseMonthlyWorkbook,
  applyMonthlySummaries,
  countsAsAttendance,
  isAnnualLeave,
  calculateLateDonation,
  calculateMissingCardDonation,
  calculateMonthlyMissingCardDonation,
  hasFullAttendance,
  fullAttendanceDisplay,
};

document.body.dataset.appReady = "true";
document.body.dataset.excelReady = String(Boolean(window.ExcelJS));
if (!window.ExcelJS) {
  setStatus("组件缺失");
  log("Excel 处理组件没有加载，请重新启动工具。", "error");
}
