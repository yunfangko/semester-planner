import {focusView,migrateFocusState,setupFocusCatalog} from './focus.js';
import {setupStudyTimer} from './study-timer.js';
import {reviewView,setupReview,restoreReviewScroll} from './review.js';
import {calendarHoliday,setupCustomHolidays} from './custom-holidays.js';
import {freeTimeView,setupFreeTime} from './free-time.js';
import {recurringView,setupRecurring,checkRecurringSchedule,recurringWeek} from './recurring.js';
let analysisScope='week';
// Pointer-opened dialogs should not retain keyboard focus rings. Keep Tab navigation visible.
document.addEventListener('pointerdown',()=>{document.documentElement.dataset.pointerInput='true';},true);
document.addEventListener('keydown',e=>{if(['Tab','Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))delete document.documentElement.dataset.pointerInput;},true);
import {analysisView} from './analysis.js';
import {examsView} from './exams.js';
import {weeklyView,setupWeekly} from './weekly.js';
import {todoView,setupTodos,selectTodoDate} from './todos.js';
import {
  TYPES,
  todaySelection,
  COLORS,
  COURSE_CATEGORIES,
  uid,
  minutes,
  clock,
  displayTime,
  eventsForDay,
  examLabels,
  totalWeeks,
  isVacation,
  withinPeriod,
  weekDates,
  weekOf,
  isIndependent,
  generalWeeks,
  localToday,
  validateTime,
  validateSemester,
  deriveWeek,
  allConflicts,
  layoutEvents,
  emptyState,
  reconfigureSemester,
} from "./core.js";
import { createRepository } from "./repository.js";
import { api, createAccountRepository } from "./account.js";
import { holidayFor, holidayStatus, holidayYears } from "./holidays.js";
const app = document.querySelector("#app"),
  dialog = document.querySelector("#editor");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const brand = `<div class="brand"><img class="brandmark" src="/semester-planner/icons/icon-192.png" alt="學期手帳標誌"><div>Semester Planner<small>學期手帳</small></div></div>`;
const weekdays = [
  "星期一",
  "星期二",
  "星期三",
  "星期四",
  "星期五",
  "星期六",
  "星期日",
];
const shortDate = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const range = (s, w) => {
  const d = weekDates(s, w);
  if (isVacation(s)) return `${shortDate(d[0] < s.startDate ? s.startDate : d[0])} – ${shortDate(d[6] > s.endDate ? s.endDate : d[6])}`;
  return `${shortDate(d[0])} – ${shortDate(d[6])}`;
};
let repo,
  state,
  loadError = "",
  page = "week",
  mobileDay = 0,
  calendarMode = null,
  drag = null,
  toastTimer;
let user = null,
  authMode = "login",
  saving = false,
  legacyRepo = null,
  legacyAvailable = false;
repo = createAccountRepository();
state = emptyState();
try {
  legacyRepo = createRepository(localStorage);
  legacyAvailable = legacyRepo.load().semesters.length > 0;
} catch {}
const semester = () =>
  state.semesters.find((s) => s.id === state.selectedSemesterId) ||
  state.semesters[0];
const week = () => state.selectedWeek;
const btn = (label, action, cls = "", attrs = "") =>
  `<button type="button" data-action="${action}" class="${cls}" ${attrs}>${label}</button>`;
function toast(message) {
  const el = document.querySelector("#toast");
  el.textContent = message;
  el.className = "show";
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ""), 4500);
}
async function commit(next, message = "已儲存至帳號") {
  next=migrateFocusState(next);
  if (saving) {
    toast("資料儲存中，請稍候。");
    return false;
  }
  saving = true;
  document.body.dataset.saving = "true";
  const previous = state;
  let saved=false;
  try {
    if (loadError)
      throw Error(
        "原始資料讀取失敗，請先下載原始資料備份，或使用有效備份還原。",
      );
    state = next;
    render();
    toast("儲存中…");
    await repo.save(next);
    saved=true;
    if (message) toast(message);
    return true;
  } catch (e) {
    const selectedSemesterId=state.selectedSemesterId, selectedWeek=state.selectedWeek;
    state=previous;
    if(state.semesters.some(s=>s.id===selectedSemesterId)) state={...state,selectedSemesterId,selectedWeek};
    render();
    toast(`無法儲存：${e.message}`);
    return false;
  } finally {
    saving = false;
    document.body.dataset.saving = "false";
    const status=document.querySelector('.save-label');if(status)status.textContent=saved?'✓ 已儲存至帳號':'儲存失敗，已還原';
  }
}
function showPanel(title, body) {
  dialog.className = "editor";
  dialog.innerHTML = `<div class="panel"><div class="panel-header"><h2>${title}</h2>${btn("✕", "close", "", 'aria-label="關閉編輯面板"')}</div>${body}</div>`;
  if (!dialog.open) dialog.showModal();
}
const field = (label, name, value = "", type = "text", extra = "") =>
  `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
const timeSelect = (label, name, value) =>
  `<label class="field">${label}<select name="${name}">${Array.from(
    { length: name === "dayStartTime" ? 48 : name === "startTime" ? 96 : 97 },
    (_, i) => clock(i * 30),
  )
    .map(
      (t) =>
        `<option value="${t}" ${value === t ? "selected" : ""}>${displayTime(t)}</option>`,
    )
    .join("")}</select></label>`;
const compactScreen = window.matchMedia("(max-width: 767px)");
const currentCalendarMode = () =>
  calendarMode || (compactScreen.matches ? "day" : "week");
compactScreen.addEventListener("change", () => {
  if (
    calendarMode === null &&
    user &&
    ["week", "base"].includes(page) &&
    !dialog.open
  )
    render();
});
function examBadges(s, w) {
  const labels = examLabels(s, w);
  return labels.length
    ? `<span class="exam-tags">${labels.map((label) => `<span class="pill exam-tag">${label}</span>`).join("")}</span>`
    : "";
}
function examWeekFields(s) {
  const count = totalWeeks(s?.mode || "16+2");
  return `<div class="exam-settings">${[
    ["midtermWeeks", "期中週"],
    ["finalWeeks", "期末週"],
  ]
    .map(
      ([name, label]) =>
        `<fieldset class="active-weeks"><legend>${label}（可複選）</legend><div class="exam-week-options">${Array.from(
          { length: 18 },
          (_, i) => i + 1,
        )
          .map(
            (w) =>
              `<label ${w > count ? "hidden" : ""}><input type="checkbox" name="${name}" value="${w}" ${s?.[name]?.includes(w) ? "checked" : ""} ${w > count ? "disabled" : ""} aria-label="${label} 第 ${w} 週">${w}</label>`,
          )
          .join("")}</div></fieldset>`,
    )
    .join(
      "",
    )}<small class="muted">僅標示週次，不會新增考試或變動課程。</small></div>`;
}
function semesterForm(s) {
  return `<form id="semester-form" class="form" data-id="${s?.id || ""}">${field("學期名稱", "name", s?.name || "", "text", 'required maxlength="80" placeholder="例如：2026 大三上"')}${field("開始日期／開學日", "startDate", s?.startDate || "", "date", 'required min="2000-01-01" max="2099-12-31"')}<div class="vacation-end" ${isVacation(s || {}) ? "" : "hidden"}>${field("結束日期", "endDate", s?.endDate || "", "date")}</div><div class="field">規劃模式<div class="mode-options">${["16", "16+2", "18", "summer", "winter"].filter(mode => !s || isVacation(s) === isVacation({mode})).map((mode) => `<label class="mode"><input name="mode" type="radio" value="${mode}" ${s && isVacation(s) !== isVacation({mode}) ? "disabled" : ""} ${(s?.mode || "16+2") === mode ? "checked" : ""}><strong>${({summer:"暑假",winter:"寒假"})[mode] || mode}</strong><small>${["summer","winter"].includes(mode) ? "自訂起訖日期" : mode === "16+2" ? "含 2 週自主學習" : "週一般教學"}</small></label>`).join("")}</div></div><div class="semester-exams" ${isVacation(s || {}) ? "hidden" : ""}>${examWeekFields(s)}</div><div class="row">${timeSelect("每日開始", "dayStartTime", s?.dayStartTime || "08:00")}${timeSelect("每日結束", "dayEndTime", s?.dayEndTime || "24:00")}</div><div class="notice" id="semester-preview">選擇開學日，即可預覽學期日期。</div><div class="error" role="alert" id="form-error"></div><div class="actions">${s ? btn("刪除學期", "delete-semester", "danger", `data-id="${s.id}"`) : ""}<button class="primary" type="submit">${s ? "儲存設定" : "建立學期 →"}</button></div><p class="form-footer">資料儲存在目前登入的帳號。</p></form>`;
}
function updateSemesterPreview(form) {
  const v = Object.fromEntries(new FormData(form));
  const vacation = isVacation(v);
  form.elements.startDate.closest('label').firstChild.textContent = vacation ? '起始日' : '開學日';
  form.elements.endDate.closest('label').firstChild.textContent = '截止日';
  form.elements.name.closest('label').firstChild.textContent = vacation ? '假期名稱' : '學期名稱';
  form.querySelector('.vacation-end').hidden = !vacation;
  form.elements.endDate.required = vacation;
  form.elements.endDate.disabled = !vacation;
  form.querySelector('.semester-exams').hidden = vacation;
  const n = totalWeeks(v.mode, v.startDate, v.endDate);
  for (const input of form.querySelectorAll(".exam-week-options input")) {
    input.disabled = vacation || Number(input.value) > n;
    input.closest("label").hidden = input.disabled;
  }
  if (vacation) {
    form.querySelector('#semester-preview').textContent = n > 0 && v.endDate >= v.startDate ? '假期：' + v.startDate + '～' + v.endDate + ' · 共 ' + n + ' 週，不套用固定課表。' : '請選擇假期開始與結束日期。';
    return;
  }
  if (!v.startDate) return;
  try {
    const s = { ...v },
      n = totalWeeks(s.mode, s.startDate, s.endDate);
    form.querySelector("#semester-preview").innerHTML =
      `<strong>Week 1｜${range(s, 1)}</strong><br>以開學日所在週的星期一 ${weekDates(s, 1)[0]} 起算。<br>共 ${n} 週 · 學期結束 ${weekDates(s, n)[6]}${s.mode === "16+2" ? "<br>Week 17–18 為自主學習週。" : ""}`;
  } catch {}
}
function accountControls() {
  return `<div class="account-controls"><span title="${esc(user.email)}">${esc(user.email)}</span>${btn("登出", "logout")}</div>`;
}
function migrationNotice() {
  return legacyAvailable
    ? `<div class="notice migration-notice">此瀏覽器有舊版課表。${btn("匯入原有課表", "migrate-local")}</div>`
    : "";
}
function renderAuth(message = "") {
  const register = authMode === "register";
  app.innerHTML = `<div class="setup-shell setup-compact">${brand}<section class="card setup-card auth-card"><h1>${register ? "建立帳號" : "登入"}</h1><form id="auth-form" class="form">${field("Email", "email", "", "email", 'required autocomplete="username" maxlength="254"')}${field("密碼", "password", "", "password", `required ${register ? 'minlength="12"' : ""} maxlength="128" autocomplete="${register ? "new-password" : "current-password"}"`)}${register ? `${field("確認密碼", "confirmPassword", "", "password", 'required minlength="12" maxlength="128" autocomplete="new-password"')}<small class="muted">密碼至少 12 個字元。</small>` : ""}<p class="error" id="auth-error" role="alert">${esc(message)}</p><button class="primary full" type="submit">${register ? "註冊" : "登入"}</button>${btn(register ? "已有帳號？登入" : "建立帳號", "auth-mode", "full", `data-mode="${register ? "login" : "register"}"`)}</form></section></div>`;
}
async function bootstrap() {
  app.innerHTML =
    '<section class="loading-screen" aria-busy="true"><div class="loading-brand"><img src="/semester-planner/icons/icon-192.png" width="72" height="72" alt=""><span class="loading-orbit" aria-hidden="true"></span></div><h1>學期手帳</h1><p role="status">正在載入你的安排<span class="loading-dots" aria-hidden="true">…</span></p><div class="loading-track" aria-hidden="true"><span></span></div></section>';
  try {
    const result = await repo.loadSession();
    user = result.user;
    if (user) {
      state = migrateFocusState(result.state);
      openToday();
      if(!semester()&&state.focusItems?.length)page="focus";
      loadError = "";
    }
    render();
    if(user)openWidgetLink();
  } catch (e) {
    user = null;
    app.innerHTML = `<section class="loading-screen"><h1>暫時無法載入</h1><p role="alert">${esc(e.message)}</p>${btn('重新載入', 'retry-load', 'primary')}</section>`;
  }
}
async function submitAuth(form) {
  const values = Object.fromEntries(new FormData(form)),
    error = form.querySelector("#auth-error"),
    button = form.querySelector('[type="submit"]');
  error.textContent = "";
  if (authMode === "register" && values.password !== values.confirmPassword) {
    error.textContent = "兩次輸入的密碼不一致。";
    return;
  }
  button.disabled = true;
  try {
    const result = await api(`/api/auth/${authMode}`, "POST", {
      email: values.email,
      password: values.password,
    });
    if(result.confirmationRequired) {
      authMode='login';
      renderAuth('請開啟驗證信確認 Email，完成後再登入。');
      return;
    }
    user = result.user;
    repo = createAccountRepository();
    state = migrateFocusState(await repo.load());
    openToday();
    if(!semester()&&state.focusItems?.length)page="focus";
    loadError = "";
    page = "week";
    authMode = "login";
    render();
    openWidgetLink();
  } catch (e) {
    error.textContent = e.message;
    button.disabled = false;
  }
}
function render() {
  if (!user) {
    renderAuth();
    return;
  }
  const s = semester();
  if (!s && page==='focus') {
    app.innerHTML=`<main class="setup-shell focus-standalone"><div class="account-header">${brand}${accountControls()}</div><div class="focus-back">${btn('建立學期／返回設定','nav','','data-page="week"')}</div>${focusView(state)}</main>`;return;
  }
  if (!s) {
    app.innerHTML = `<div class="setup-shell setup-compact"><div class="account-header">${brand}${accountControls()}</div><section class="card setup-card"><h1>建立學期</h1><p><button data-action="nav" data-page="focus">先使用專注計時 →</button></p>${migrationNotice()}${loadError ? `<p class="error">無法讀取原始資料：${esc(loadError)}</p>${btn("下載原始資料", "raw-export")}<label class="field">使用備份還原<input type="file" id="import-file" accept=".json"></label>` : semesterForm(null)}</section></div>`;
    return;
  }
  if (isVacation(s) && page === "base") page = "week";
  app.innerHTML = `<div class="mobile-bar"><button data-action="mobile-menu" aria-label="開啟或關閉導覽">☰ 選單</button><strong>${page==="focus"?"專注計時":esc(s.name)}</strong></div><div class="workspace"><aside class="sidebar">${brand}${periodCards(s)}<nav aria-label="主要導覽">${[
    ["week", "▦", "本週課表"],
    ["exams", "▧", "全學期考試"],
    ["review", "◫", "複習進度"],
    ["focus", "◷", "專注計時"],
    ["todos", "☑", "每日待辦"],
    ["plan", "▣", "週計畫"],
    ["analysis", "◷", "時間分析"],
    ["base", "▤", "固定課表"],
    ["weeks", "▥", "學期週次"],
    ["settings", "⚙", "學期設定"],
    ["data", "⇅", "資料管理"],
  ]
    .filter(([p]) => p !== "base" || !isVacation(s))
    .map(([p, icon, title]) =>
      btn(
        `<span class="nav-icon" aria-hidden="true">${icon}</span>${title}`,
        "nav",
        page === p ? "active" : "",
        `data-page="${p}" ${page === p ? 'aria-current="page"' : ""}`,
      ),
    )
    .join(
      "",
    )}</nav><div class="sidebar-bottom"><div class="local-label">帳號資料</div>${accountControls()}<small>SEMESTER PLANNER · V0.1</small></div></aside><main class="main"><header class="topbar"><span>${page==="focus"?"我的專注":"我的學期"} <span class="slash">/</span> <strong>${{ week: "本週課表", todos: "每日待辦", plan: "週計畫", analysis: "時間分析", exams: "全學期考試", review: "複習進度", focus: "專注計時", base: "固定課表", weeks: "學期週次", settings: "學期設定", data: "資料管理" }[page]}</strong></span><span class="save-label" role="status">${saving ? "儲存中…" : "✓ 已儲存至帳號"}</span></header><div class="content">${page === "focus" ? focusView(state) : page === "review" ? reviewView(state,s) : page === "exams" ? examsView(state,s) : page === "analysis" ? analysisView(state,s,analysisScope) : page === "plan" ? weeklyView(state,s) : page === "todos" ? todoView(state,s) : page === "week" || page === "base" ? calendarView(s) : page === "weeks" ? weeksView(s) : page === "settings" ? `<div class="page-heading"><div><div class="eyebrow">SEMESTER SETTINGS</div><h1>學期設定</h1></div></div><div class="card settings-card">${semesterForm(s)}</div>` : dataView()}</div></main></div>`;
  if (page === "review") restoreReviewScroll();
  if (page === "settings")
    updateSemesterPreview(document.querySelector("#semester-form"));
}
function calendarView(s) {
  const base = page === "base",
    dates = weekDates(s, week()),
    all = base
      ? state.courses
          .filter((c) => c.semesterId === s.id)
          .map((c) => ({
            ...c,
            date: dates[c.weekday - 1],
            type: "course",
            kind: "base",
            key: `base:${c.id}`,
            baseId: c.id,
          }))
      : deriveWeek(state, s, week());
  const calendarEvents = base
    ? all
    : [
        ...(week() > 1 ? deriveWeek(state, s, week() - 1) : []),
        ...all,
        ...(week() < totalWeeks(s.mode, s.startDate, s.endDate)
          ? deriveWeek(state, s, week() + 1)
          : []),
      ];
  const active = all.filter((e) => !e.cancelled),
    cancelled = all.filter((e) => e.cancelled),
    hours = active.reduce(
      (a, e) => a + (minutes(e.endTime) - minutes(e.startTime)) / 60,
      0,
    ),
    start = minutes(s.dayStartTime),
    end = minutes(s.dayEndTime),
    rows = (end - start) / 30,
    offscreen = active.filter(
      (e) => minutes(e.startTime) < start || minutes(e.endTime) > end,
    );
  return `<div class="page-heading"><div><div class="eyebrow">${base ? "YOUR WEEKLY FOUNDATION" : esc(s.name.toUpperCase())}</div><div class="title-line"><h1>${base ? "固定課表" : `第 ${String(week()).padStart(2, "0")} 週`}</h1>${!base ? `<span class="date-range">${dates[0].slice(0, 4)} / ${range(s, week())}</span>` : ""}${!base && isIndependent(s, week()) ? '<span class="pill orange">自主學習週</span>' : ""}${!base ? examBadges(s, week()) : ""}</div><p class="muted subtitle">${base ? "一次建立課程，套用到你選擇的週次。" : "點選或拖曳空白時段以新增事項。"}</p></div>${btn(base ? "＋ 新增固定課程" : "＋ 新增事項", "new-event", "primary")}</div>${
    base
      ? '<div class="notice orange template-notice">固定課表的修改會影響多個週次；單週的變動請至「本週課表」調整。</div>'
      : `<div class="week-strip"><div class="week-caption">學期週次<small>WEEK ${week()} / ${totalWeeks(s.mode, s.startDate, s.endDate)}</small></div><div class="week-buttons">${Array.from(
          { length: totalWeeks(s.mode, s.startDate, s.endDate) },
          (_, i) => i + 1,
        )
          .map((w) =>
            btn(
              `${String(w).padStart(2, "0")}${
                examLabels(s, w).length
                  ? `<span class="exam-indicator">${examLabels(s, w)
                      .map((x) => (x === "期中週" ? "中" : "末"))
                      .join("/")}</span>`
                  : ""
              }${state.overrides.some((o) => o.semesterId === s.id && o.weekNumber === w) ? "<i></i>" : ""}`,
              "jump-week",
              `${w === week() ? "selected" : ""} ${isIndependent(s, w) ? "independent" : ""}`,
              `data-week="${w}" aria-label="第 ${w} 週${isIndependent(s, w) ? " 自主學習週" : ""}${examLabels(s, w).join("、")}" aria-pressed="${w === week()}"`,
            ),
          )
          .join("")}</div></div>`
  }
 ${!base?freeTimeView(state,s,dates[mobileDay])+recurringView(state,s,dates[mobileDay]):''}
 <div class="calendar-card view-${calendarMode || "auto"}"><div class="calendar-toolbar"><div class="row">${!base ? `${btn("‹", "prev-week", "", 'aria-label="上一週" ' + (week() === 1 ? "disabled" : ""))}${btn("›", "next-week", "", 'aria-label="下一週" ' + (week() === totalWeeks(s.mode, s.startDate, s.endDate) ? "disabled" : ""))}${btn("回到本週", "today")}` : "<strong>每週固定安排</strong>"}<span class="toolbar-summary">${active.length} 項安排 <span>·</span> ${hours} 小時</span></div><div class="view-switch" role="group" aria-label="課表瀏覽方式">${btn("單日", "calendar-mode", currentCalendarMode() === "day" ? "selected" : "", `data-mode="day" aria-pressed="${currentCalendarMode() === "day"}"`)}${btn("週", "calendar-mode", currentCalendarMode() === "week" ? "selected" : "", `data-mode="week" aria-pressed="${currentCalendarMode() === "week"}"`)}</div><div class="legend"><span>▰ 固定課程</span><span>▱ 個人安排</span><span class="changed-label">▏本週修改</span></div></div><div class="mobile-days">${dates.map((d, i) => btn(`${weekdays[i].slice(-1)} ${shortDate(d)}`, "day", (mobileDay === i ? "selected " : "")+(!base&&(i>=5||calendarHoliday(state,d))?"holiday":""), `data-day="${i}"`)).join("")}</div>${!active.length ? `<div class="empty-tip"><strong>${base ? "還沒有固定課程" : "這一週，從空白開始。"}</strong><span>${base ? "新增第一堂課，建立每週的節奏。" : "點選下方時間格，或按右上角「新增事項」。"}</span></div>` : ""}
 <div class="calendar-scroll"><div class="calendar" style="--mobile-day:${mobileDay}"><div class="calendar-head"><div class="time-head">${base ? "GMT+8" : '<button class="holiday-time-button" type="button" data-custom-holiday aria-label="當日放假" title="設定當日放假"><span>當日<br>放假</span></button>'}</div>${dates.map((d, i) => `<div class="day-head ${i >= 5 || (!base && calendarHoliday(state,d)) ? "holiday" : ""} ${d === localToday() && !base ? "today" : ""} ${i === mobileDay ? "mobile-visible" : ""}" data-day="${i}"><span>${weekdays[i]}${i >= 5 ? " · 週末" : ""}</span><strong>${base ? ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"][i] : shortDate(d)}</strong>${!base && calendarHoliday(state,d) ? `<small title="${esc(calendarHoliday(state,d))}">${esc(calendarHoliday(state,d))}</small>` : ""}</div>`).join("")}</div><div class="calendar-body" style="height:${rows * 38}px"><div class="time-axis">${Array.from({ length: rows }, (_, i) => `<div style="top:${i * 38}px">${displayTime(clock(start + i * 30))}</div>`).join("")}</div>${dates
   .map((d, day) => {
     if(currentCalendarMode()==='day' && day!==mobileDay) return '';
     const ev = layoutEvents(eventsForDay(calendarEvents, d, start, end));
     return `<div class="day-column ${d === localToday() && !base ? "today-column" : ""} ${day === mobileDay ? "mobile-visible" : ""}" data-day="${day}" style="height:${rows * 38}px">${Array.from({ length: rows }, (_, i) => `<button type="button" class="slot" ${withinPeriod(s,d) ? "" : "disabled title=假期範圍外"} data-slot="${i}" data-day="${day}" style="top:${i * 38}px" aria-label="${base ? weekdays[day] : d} ${displayTime(clock(start + i * 30))} 新增${base ? "固定課程" : "事項"}"><span>＋</span></button>`).join("")}${ev
       .map((e) => {
         const a = e.displayStart,
           b = e.displayEnd;
         if (b <= a) return "";
         let status =
           e.kind === "base"
             ? (COURSE_CATEGORIES[e.courseCategory || "school"] + " · 固定")
             : e.kind === "modify"
               ? "本週已修改"
               : e.kind === "add"
                 ? "本週臨時課程"
                 : `個人安排 · ${TYPES[e.type]}`;
         if(e.lanes>1)status += " · 同時進行";
         const prefix =
           e.kind === "base"
             ? "↻ "
             : e.kind === "modify"
               ? "改 · "
               : e.kind === "add"
                 ? "臨 · "
                 : "";
         return `<button type="button" class="event ${e.kind} ${b - a === 30 ? "short-event" : ""} ${e.completed ? "completed" : ""}" data-action="edit-event" data-key="${e.key}" data-day="${day}" data-source-week="${e.weekNumber || week()}" style="top:${((a - start) / 30) * 38 + 2}px;height:${((b - a) / 30) * 38 - 4}px;left:calc(${(e.lane / e.lanes) * 100}% + 3px);width:calc(${100 / e.lanes}% - 6px);--event-color:${e.color}" aria-label="${esc(`${e.title}，${status}，${e.date} ${displayTime(e.startTime)}–${displayTime(e.endTime)}${e.completed ? "，已完成" : ""}`)}" title="${esc(`${e.title} · ${status} ${displayTime(e.startTime)}–${displayTime(e.endTime)}`)}"><strong>${e.completed ? "✓ " : ""}${e.continued ? "跨日 · " : ""}${prefix}${esc(e.title)}</strong><span>${displayTime(e.startTime)}–${displayTime(e.endTime)}</span>${b - a >= 90 ? `<span>${esc(e.room || e.subject || TYPES[e.type])}</span>` : ""}${b - a >= 60 ? `<small>${status}</small>` : ""}</button>`;
       })
       .join("")}</div>`;
   })
   .join(
     "",
   )}</div></div></div>${cancelled.length ? `<div class="exceptions"><strong>本週已停課</strong>${cancelled.map((e) => btn(`${esc(e.title)} · ${displayTime(e.startTime)}　查看／恢復`, "edit-event", "", `data-key="${e.key}"`)).join("")}</div>` : ""}${offscreen.length ? `<div class="exceptions"><strong>部分事項超出顯示時間</strong>${offscreen.map((e) => btn(`${esc(e.title)} ${displayTime(e.startTime)}–${displayTime(e.endTime)}`, "edit-event", "", `data-key="${e.key}"`)).join("")}</div>` : ""}</div><footer class="calendar-footer"><span>${base ? "適用週次可在課程編輯面板調整。" : holidayStatus(dates)}</span><span>${base ? "單週變動不會更動固定課表。" : "假日僅供提示，課程是否停課依學校公告。"}</span></footer>`;
}
function weeksView(s) {
  return `<div class="page-heading"><div><div class="eyebrow">THE BIG PICTURE</div><h1>學期週次</h1></div></div><div class="weeks-grid">${Array.from(
    { length: totalWeeks(s.mode, s.startDate, s.endDate) },
    (_, i) => i + 1,
  )
    .map((w) => {
      const events = deriveWeek(state, s, w),
        changes = state.overrides.filter(
          (o) => o.semesterId === s.id && o.weekNumber === w,
        ).length;
      return `<button class="week-card ${w === week() ? "current" : ""}" data-action="jump-week" data-week="${w}"><span>WEEK ${String(w).padStart(2, "0")}</span><strong>${range(s, w)}</strong>${examBadges(s, w)}<small>${isVacation(s) ? (s.mode === "summer" ? "暑假" : "寒假") : isIndependent(s, w) ? "自主學習週" : "一般教學週"} · ${events.filter((e) => !e.cancelled).length} 項安排${changes ? ` · ${changes} 個變更` : ""}</small></button>`;
    })
    .join("")}</div>`;
}
function dataView() {
  return `<div class="page-heading"><div><div class="eyebrow">KEEP YOUR PLANS SAFE</div><h1>資料管理</h1><p class="muted">匯出或還原目前帳號的課表資料。</p></div></div>${migrationNotice()}<div class="data-grid"><section class="card"><h2>Android 主畫面小工具（測試版）</h2><p>可切換未來一週待辦（含無日期）及今日行程，待辦可直接勾選完成，需 Android 8.0 以上。安裝後開啟「學期手帳小工具」，用雲端帳密登入，再按「加入主畫面小工具」。</p><p><a href="/semester-planner/widget-download.html" target="_blank" rel="noopener">↓ 下載小工具 APK</a></p><p class="muted">非 Google Play 安裝，尚未完成實體手機驗證。背景更新可能受省電限制；可手動更新。完成狀態以每日待辦為準。</p></section><section class="card"><h2>匯出完整備份</h2><p class="muted">包含所有學期、固定課表、單週變更與個人事項。</p><div class="data-count"><strong>${state.semesters.length}</strong> 個學期 <strong>${state.courses.length}</strong> 堂固定課</div>${btn("↓ 下載 JSON 備份", "export", "primary")}</section><section class="card"><h2>從備份還原</h2><p class="muted">匯入前會驗證內容。確認後將取代此帳號的全部課表資料。</p><label class="field">選擇 JSON 檔案<input type="file" id="import-file" accept=".json,application/json"></label></section><section class="card"><h2>國定假日資料</h2><p class="muted">按年度管理；未載入的年度會在課表明確標示。</p>${Object.entries(
    holidayYears,
  )
    .map(
      ([y, data]) =>
        `<p>${y} · 已載入 · 更新 ${data.updatedAt}<br><a href="${data.source}" target="_blank" rel="noopener">查看行政院人事行政總處來源 ↗</a></p>`,
    )
    .join(
      "",
    )}<small class="muted">此提示不會自動停課；學校行事曆請另行確認。</small></section><section class="card danger-card"><h2>清除所有資料</h2><p class="muted">刪除 ${state.semesters.length} 個學期及所有相關安排，無法復原。請先下載備份。</p>${btn("清除所有資料", "clear", "danger")}</section></div>`;
}
function findEvent(key) {
  const s = semester();
  return (
    page === "base"
      ? state.courses
          .filter((c) => c.semesterId === s.id)
          .map((c) => ({
            ...c,
            date: weekDates(s, week())[c.weekday - 1],
            kind: "base",
            type: "course",
            baseId: c.id,
            key: `base:${c.id}`,
          }))
      : deriveWeek(state, s, week())
  ).find((e) => e.key === key);
}
function eventPanel(
  event = null,
  day = mobileDay,
  startTime = null,
  endTime = null,
  seed = null,
) {
  const s = semester();
  if (isVacation(s) && !event && !withinPeriod(s, weekDates(s,week())[day])) day = weekDates(s,week()).findIndex(d => withinPeriod(s,d));
  const base = page === "base",
    c = event?.baseId ? state.courses.find((c) => c.id === event.baseId) : null,
    initial = event || seed || {
      title: "",
      type: base ? "course" : "study",
      date: weekDates(s, week())[day],
      startTime: startTime || s.dayStartTime,
      endTime:
        endTime ||
        clock(Math.min(minutes(startTime || s.dayStartTime) + 30, 2880)),
      color: base ? COLORS[0] : COLORS[1],
    },
    activeWeeks = c?.activeWeeks || generalWeeks(s),
    scope = base ? "template" : c ? "week" : "personal";
  showPanel(
    event ? "編輯安排" : base ? "新增固定課程" : "新增事項",
    `<div class="editor-context">${esc(s.name)} <span>Week ${week()} · ${range(s, week())}</span></div><form id="event-form" class="form" data-key="${event?.key || ""}" data-base="${base}" data-base-id="${c?.id || ""}">${c && !base ? `<label class="field scope-field">作用範圍<select name="scope"><option value="week">僅修改目前週次（Week ${week()}）</option><option value="future">修改固定課表與後續適用週次</option></select></label>` : `<input type="hidden" name="scope" value="${scope}">`}${event?.cancelled ? '<div class="notice orange">這堂課本週已停課。儲存修改可恢復為本週調課，或直接恢復固定課表。</div>' : ""}${field("標題", "title", initial.title, "text", 'required maxlength="120" placeholder="替這段時間取個名字"')}<label class="field">類型<select name="type" ${base ? "disabled" : ""}>${Object.entries(
      TYPES,
    )
      .map(
        ([value, label]) =>
          `<option value="${value}" ${initial.type === value ? "selected" : ""}>${label}</option>`,
      )
      .join(
        "",
      )}</select></label>${base || c ? `<label class="field">固定安排分類<select name="courseCategory">${Object.entries(COURSE_CATEGORIES).map(([key,label])=>`<option value="${key}" ${(initial.courseCategory || "school") === key ? "selected" : ""}>${label}</option>`).join("")}</select></label>` : ""}${field("科目（選填）", "subject", initial.subject)}${base ? `<label class="field">星期<select name="weekday">${weekdays.map((d, i) => `<option value="${i + 1}" ${(c?.weekday || day + 1) === i + 1 ? "selected" : ""}>${d}</option>`).join("")}</select></label>` : field("日期", "date", initial.date, "date", `required min="${isVacation(s) ? s.startDate : weekDates(s, 1)[0]}" max="${isVacation(s) ? s.endDate : weekDates(s, totalWeeks(s.mode, s.startDate, s.endDate))[6]}"`)}<div id="event-week" class="notice">${base ? "固定課表 · 依下方適用週次重複" : `Week ${weekOf(s, initial.date)} · ${initial.date}`}</div><div class="row">${timeSelect("開始時間", "startTime", initial.startTime)}${timeSelect("結束時間", "endTime", initial.endTime)}</div>${field("教室／地點（選填）", "room", initial.room)}${field("教師（選填）", "teacher", initial.teacher)}<fieldset class="color-field"><legend>顏色</legend>${COLORS.map((color, i) => `<label title="${["藍色", "橘色", "灰色", "青色", "紫色", "黃色", "綠色", "紅色"][i]}" style="--swatch:${color}"><input type="radio" name="color" value="${color}" ${(COLORS.includes(initial.color) ? initial.color === color : i === 0) ? "checked" : ""} aria-label="${["藍色", "橘色", "灰色", "青色", "紫色", "黃色", "綠色", "紅色"][i]}"><span></span></label>`).join("")}</fieldset><label class="field">備註<textarea name="note" maxlength="3000" placeholder="補充這次安排的細節">${esc(initial.note)}</textarea></label>${!base ? `<label class="check"><input type="checkbox" name="addTodo">同時加入當日待辦</label><label class="check"><input type="checkbox" name="showInWidget">顯示於 Android 未來七天小工具（同時建立待辦）</label><small class="muted">以標題與備註建立待辦；已有連結待辦時沿用，不重複新增。加入小工具只影響這次安排，不套用到其他週。</small>` : ""}${!base ? `<label class="check"><input type="checkbox" name="completed" ${initial.completed ? "checked" : ""}>標記為已完成</label>` : ""}${
      base
        ? `<fieldset class="active-weeks"><legend>適用週次</legend><div>${Array.from(
            { length: totalWeeks(s.mode, s.startDate, s.endDate) },
            (_, i) => i + 1,
          )
            .map(
              (w) =>
                `<label><input type="checkbox" name="activeWeeks" value="${w}" ${activeWeeks.includes(w) ? "checked" : ""}>${w}</label>`,
            )
            .join(
              "",
            )}</div><small class="muted">16+2 制的第 17、18 週預設不套用。</small></fieldset>`
        : ""
    }${c ? `<details class="original"><summary>查看原固定課表${event.kind === "modify" ? "與本週變更" : ""}</summary><p>${esc(c.title)}<br>${weekdays[c.weekday - 1]} ${displayTime(c.startTime)}–${displayTime(c.endTime)}<br>教室：${esc(c.room || "未填寫")} · 教師：${esc(c.teacher || "未填寫")}<br>適用週次：${c.activeWeeks.join("、")}</p>${event.kind === "modify" ? `<p>本週：${esc(initial.title)}<br>${initial.date} ${displayTime(initial.startTime)}–${displayTime(initial.endTime)}<br>教室：${esc(initial.room || "未填寫")}<br>備註：${esc(initial.note || "無")}</p>` : ""}</details>` : ""}<div class="error" id="form-error" role="alert"></div><div class="actions">${event ? (c && !base ? (event.cancelled ? "" : btn("本週停課", "cancel-course", "danger", `data-id="${c.id}"`)) : btn("刪除", "delete-event", "danger", `data-key="${event.key}"`)) : ""}${btn("取消", "close")}<button class="primary" type="submit">儲存</button></div>${event?.overrideId && c ? btn("↶ 恢復固定課表", "restore", "full", `data-id="${event.overrideId}"`) : ""}</form>`,
  );
  if(seed?.recurringTaskId){const f=document.querySelector('#event-form');f.dataset.recurringTaskId=seed.recurringTaskId;f.dataset.recurringWeek=String(seed.recurringWeek);const notice=document.createElement('p');notice.className='notice';notice.textContent=`請在 ${seed.deadlineDate} ${seed.deadlineTime} 前排入；預計完成所需 ${seed.duration} 分鐘，已安排 ${seed.planned} 分鐘，尚需安排 ${seed.remaining} 分鐘。這次可只安排部分時間。`;f.prepend(notice);}
  updateActivityFields();
  const recurringId=seed?.recurringTaskId||event?.recurringTaskId,originWeek=seed?.recurringWeek||event?.recurringWeek;
  if(recurringId){const form=document.querySelector('#event-form'),preview=document.createElement('p');preview.className='notice';preview.id='recurring-time-preview';form.querySelector('.actions').before(preview);const update=()=>{try{if(!Number.isFinite(Date.parse(form.elements.date.value)))throw Error("日期無效");validateTime(form.elements.startTime.value,form.elements.endTime.value);const next={...state,events:state.events.filter(e=>e.id!==event?.id).concat({id:'preview',semesterId:s.id,recurringTaskId:recurringId,recurringWeek:originWeek,date:form.elements.date.value,startTime:form.elements.startTime.value,endTime:form.elements.endTime.value})},total=recurringWeek(next,s,originWeek).find(t=>t.id===recurringId);preview.textContent=total?`本次安排 ${minutes(form.elements.endTime.value)-minutes(form.elements.startTime.value)} 分鐘；儲存後累計已安排 ${total.planned} 分鐘，尚需安排 ${total.remaining} 分鐘。${total.planned>total.duration?'已超過預計所需時間，可自行調整。':''}`:'';}catch{preview.textContent='請選擇有效日期與開始／結束時間，以計算剩餘時間。';}};form.addEventListener('change',update);update();}
}
function updateActivityFields() {
  const form=document.querySelector('#event-form');if(!form)return;
  const type=form.elements.courseCategory?.value==='work'?'work':form.elements.courseCategory?.value==='sport'?'sport':form.elements.type.value;
  const labels={preparation:['備課科目','教材／教案細項'],study:['科目','讀書細項'],assignment:['科目','作業項目／繳交內容'],work:['工作／班別','工作細項'],sport:['運動項目','訓練細項'],certification:['證照名稱','準備章節／練習細項'],course:['科目','課堂細項'],exam:['考試科目','考試範圍'],activity:['活動名稱','活動細項'],commute:['路線／交通方式','通勤細項'],meal:['用餐內容','用餐備註'],rest:['休息方式','休息備註'],other:['相關項目','細項']}[type]||['科目','細項'];
  for(const [name,label] of [['subject',labels[0]],['note',labels[1]]]){const el=form.elements[name];el.closest('label').firstChild.textContent=label+'（選填）';el.placeholder=label;}
  form.elements.teacher.closest('label').hidden=!['course','study','exam','certification'].includes(type);
}
function errorForm(message) {
  const el = dialog.open
    ? dialog.querySelector("#form-error")
    : document.querySelector("#form-error");
  el.textContent = message;
  el.scrollIntoView({ block: "nearest" });
}
function conflictKey(a, b) {
  return `${a.weekNumber}:${[`${a.key}:${a.date}:${displayTime(a.startTime)}:${displayTime(a.endTime)}`, `${b.key}:${b.date}:${displayTime(b.startTime)}:${displayTime(b.endTime)}`].sort().join("|")}`;
}
function checkConflicts(next, s) {
  const before = new Set(
      allConflicts(state, s).map(([a, b]) => conflictKey(a, b)),
    ),
    pairs = allConflicts(next, s).filter(
      ([a, b]) => !before.has(conflictKey(a, b)),
    );
  if (!pairs.length) return true;
  return confirm(
    `有 ${pairs.length} 組時間衝突：\n${pairs
      .slice(0, 6)
      .map(
        ([a, b]) =>
          `${a.date}：${a.title} ${displayTime(a.startTime)}–${displayTime(a.endTime)} 與 ${b.title} ${displayTime(b.startTime)}–${displayTime(b.endTime)}`,
      )
      .join("\n")}\n\n仍要儲存嗎？原事項會保留，並排顯示。`,
  );
}
async function saveEvent(form) {
  try {
    const v = Object.fromEntries(new FormData(form)),
      s = semester(),
      next = structuredClone(state),
      now = new Date().toISOString();
    validateTime(v.startTime, v.endTime);
    if (!v.title.trim()) throw Error("請填寫標題。");
    const base = form.dataset.base === "true",
      c = state.courses.find((c) => c.id === form.dataset.baseId),
      old = form.dataset.key ? findEvent(form.dataset.key) : null,
      changes = {
        title: v.title.trim(),
        type: base ? "course" : v.type,
        subject: v.subject,
        room: v.room,
        teacher: v.teacher,
        startTime: v.startTime,
        endTime: v.endTime,
        color: v.color,
        note: v.note,
        completed: v.completed === "on",
      };
    if(base || c) changes.courseCategory = v.courseCategory || "school";
    if (base) {
      const activeWeeks = new FormData(form).getAll("activeWeeks").map(Number);
      if (!activeWeeks.length) throw Error("至少選擇一個適用週次。");
      if (
        c &&
        !confirm(
          `將修改 ${activeWeeks.length} 個適用週次的固定課表。現有 ${state.overrides.filter((o) => o.targetCourseId === c.id).length} 筆單週變更會保留；取消適用週次的相關變更將移除。確定繼續？`,
        )
      )
        return;
      const course = {
        ...c,
        ...changes,
        id: c?.id || uid(),
        semesterId: s.id,
        weekday: Number(v.weekday),
        activeWeeks,
      };
      if (c)
        next.courses = next.courses.map((x) => (x.id === c.id ? course : x));
      else next.courses.push(course);
      next.overrides = next.overrides.filter(
        (o) =>
          o.targetCourseId !== course.id || activeWeeks.includes(o.weekNumber),
      );
    } else {
      const w = weekOf(s, v.date);
      if (!withinPeriod(s, v.date) || w < 1 || w > totalWeeks(s.mode, s.startDate, s.endDate))
        throw Error("日期必須在學期範圍內。");
      Object.assign(changes, {
        date: v.date,
        weekday: ((new Date(`${v.date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1,
      });
      if (c) {
        if (w !== week())
          throw Error("單週調課必須留在目前週次內；跨週補課請另建臨時課程。");
        if (v.scope === "future") {
          const affected = c.activeWeeks.filter((w) => w >= week());
          if (
            !confirm(
              `將更新固定課表從 Week ${week()} 起的 ${affected.length} 個適用週次。之前的課程保留，後續已有的單週變更仍優先套用。確定修改？`,
            )
          )
            return;
          const past = c.activeWeeks.filter((w) => w < week()),
            futureId = past.length ? uid() : c.id,
            newCourse = {
              ...c,
              ...changes,
              type: "course",
              id: futureId,
              activeWeeks: affected,
            };
          delete newCourse.date;
          if (past.length) {
            next.courses = next.courses.map((x) =>
              x.id === c.id ? { ...x, activeWeeks: past } : x,
            );
            next.courses.push(newCourse);
            next.overrides = next.overrides.map((o) =>
              o.targetCourseId === c.id && o.weekNumber >= week()
                ? { ...o, targetCourseId: futureId }
                : o,
            );
          } else
            next.courses = next.courses.map((x) =>
              x.id === c.id ? newCourse : x,
            );
        } else {
          next.overrides = next.overrides.filter(
            (o) => !(o.targetCourseId === c.id && o.weekNumber === week()),
          );
          next.overrides.push({
            id: old?.overrideId || uid(),
            semesterId: s.id,
            weekNumber: week(),
            targetCourseId: c.id,
            action: "modify",
            changes,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else if (old?.kind === "add" || (!old && changes.type === "course" && !isVacation(s))) {
        const override = {
          id: old?.id || uid(),
          semesterId: s.id,
          weekNumber: w,
          action: "add",
          changes,
          createdAt: old?.createdAt || now,
          updatedAt: now,
        };
        if (old)
          next.overrides = next.overrides.map((o) =>
            o.id === old.id ? override : o,
          );
        else next.overrides.push(override);
      } else {
        const recurringTaskId=old?.recurringTaskId||form.dataset.recurringTaskId,recurringWeek=old?.recurringWeek||Number(form.dataset.recurringWeek);
        if(recurringTaskId)checkRecurringSchedule(state,s,recurringTaskId,recurringWeek,v.date,v.startTime,v.endTime,old?.id);
        const e = {
          ...changes,
          id: old?.id || uid(),
          semesterId: s.id,
          weekNumber: w,
          createdAt: old?.createdAt || now,
          updatedAt: now,
          ...(recurringTaskId?{recurringTaskId,recurringWeek}:{}),
        };
        if (old)
          next.events = next.events.map((x) => (x.id === old.id ? e : x));
        else next.events.push(e);
      }
      next.selectedWeek = w;
    }
    if (!base && (v.addTodo === 'on' || v.showInWidget === 'on')) {
      const current=deriveWeek(next,s,next.selectedWeek);
      const added=current.find(e=>old && e.key===old.key && e.date===v.date) || current.find(e=>e.title===changes.title && e.date===v.date && e.startTime===v.startTime && !deriveWeek(state,s,next.selectedWeek).some(previous=>previous.key===e.key));
      if(!added) throw Error('無法找到已儲存的安排，請重新選擇待辦。');
      next.todos=next.todos||[];
      const existing=next.todos.find(t=>t.semesterId===s.id && ((t.eventKey===added.key&&t.date===v.date) || (old&&t.eventKey===old.key&&t.date===old.date)));
      if(existing){existing.eventKey=added.key;existing.date=v.date;if(v.showInWidget==='on')existing.showInWidget=true;}
      else next.todos.push({id:uid(),semesterId:s.id,date:v.date,title:changes.title,note:changes.note||'',completed:false,showInWidget:v.showInWidget==='on',eventKey:added.key});
    }
    if (!checkConflicts(next, s)) return;
    if (await commit(next)) dialog.close();
  } catch (e) {
    errorForm(e.message);
  }
}
async function saveSemester(form) {
  try {
    const data = new FormData(form);
    const v = {
      ...Object.fromEntries(data),
      midtermWeeks: data.getAll("midtermWeeks").map(Number),
      finalWeeks: data.getAll("finalWeeks").map(Number),
    };
    validateSemester(v);
    const old = state.semesters.find((s) => s.id === form.dataset.id),
      now = new Date().toISOString(),
      s = {
        ...v,
        id: old?.id || uid(),
        totalWeeks: totalWeeks(v.mode, v.startDate, v.endDate),
        createdAt: old?.createdAt || now,
        updatedAt: now,
      };
    let next = structuredClone(state);
    if (old) {
      if (old.startDate !== s.startDate || old.mode !== s.mode || old.endDate !== s.endDate) {
        const affected = state.events.filter((e) => e.semesterId === old.id),
          removed = affected.filter((e) => e.weekNumber > s.totalWeeks).length,
          removedO = state.overrides.filter(
            (o) => o.semesterId === old.id && o.weekNumber > s.totalWeeks,
          ).length;
        if (
          !confirm(
            `${isVacation(s) ? "假期範圍外的安排會刪除。" : ""}學期日期將變成 ${weekDates(s, 1)[0]}～${weekDates(s, s.totalWeeks)[6]}。\n${affected.length} 筆個人事項會保留相對週次與星期，日期隨開學週移動。\n超出新學期的 ${removed} 筆事項、${removedO} 筆單週變更會刪除；固定課程適用週次會截短，完全沒有適用週的課程會移除。延長學期不自動新增適用週。超出學期範圍的期中／期末週設定也會移除。\n每日待辦也會隨日期移動，超出範圍將刪除。\n確定套用？`,
          )
        )
          return;
      }
      next = reconfigureSemester(next, old, s);
    } else {
      next.semesters.push(s);
      next.selectedSemesterId = s.id;
      next.selectedWeek = 1;
      page = "week";
    }
    if (await commit(next)) dialog.close();
  } catch (e) {
    errorForm(e.message);
  }
}
function download(text, name) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function importFile(file) {
  if (!file) return;
  try {
    if (file.size > 5000000) throw Error("檔案不可超過 5 MB。");
    const next = migrateFocusState(repo.import(await file.text()));
    if (
      !confirm(
        `備份包含 ${next.semesters.length} 個學期、${next.courses.length} 堂固定課、${next.overrides.length} 筆單週變更及 ${next.events.length} 筆個人事項。\n將取代目前帳號的全部課表資料，無法復原。確定匯入？`,
      )
    )
      return;
    await repo.save(next);
    loadError = "";
    state = next;
    page = "week";
    render();
    toast("備份已還原");
  } catch (e) {
    toast(`匯入失敗：${e.message}`);
  }
}
async function navigateWeek(w) {
  const s = semester();
  if (w < 1 || w > totalWeeks(s.mode, s.startDate, s.endDate)) return;
  page = "week";
  state = {...state,selectedWeek:w};
  render();
  return true;
}
async function handleAction(button) {
  const action = button.dataset.action,
    s = semester();
  if (saving && !['nav','day','calendar-mode','mobile-menu','prev-week','next-week','jump-week','today','switch-period'].includes(action)) { toast('儲存中，請稍候再修改。'); return; }
  switch (action) {
    case "retry-load":
      await bootstrap();
      break;
    case "switch-period": {
      if (!state.semesters.some(x => x.id === button.dataset.id)) break;
      document.body.classList.remove("menu-open");
      page = 'week';
      mobileDay = 0;
      state={...state,selectedSemesterId:button.dataset.id,selectedWeek:1};
      render();
      document.querySelector('.period-card[aria-pressed="true"]')?.focus({preventScroll:true});
      break;
    }
    case "calendar-mode":
      calendarMode = button.dataset.mode;
      render();
      break;
    case "auth-mode":
      authMode = button.dataset.mode;
      renderAuth();
      break;
    case "logout":
      try {
        await api("/api/auth/logout", "POST", {});
        user = null;
        state = emptyState();
        loadError = "";
        dialog.close();
        render();
      } catch (e) {
        toast(e.message);
      }
      break;
    case "migrate-local":
      try {
        const candidate = legacyRepo.load();
        if (
          confirm(
            `將原本瀏覽器中的 ${candidate.semesters.length} 個學期匯入此帳號，取代此帳號目前課表。原始瀏覽器資料仍保留。確定匯入？`,
          )
        ) {
          if (await commit(candidate, "原有資料已匯入帳號")) {
            legacyAvailable = false;
            render();
          }
        }
      } catch (e) {
        toast(e.message);
      }
      break;
    case "close":
      dialog.close();
      break;
    case "nav":
      document.body.classList.remove("menu-open");
      page = button.dataset.page;
      render();
      break;
    case "new-semester":
      showPanel("建立學期／假期", semesterForm(null));
      updateSemesterPreview(document.querySelector("#semester-form"));
      break;
    case "new-event":
      eventPanel();
      break;
    case "edit-event": {
      const sourceWeek = Number(button.dataset.sourceWeek);
      if (sourceWeek && (sourceWeek !== week() || page === "exams") && page !== "base")
        await navigateWeek(sourceWeek);
      const e = findEvent(button.dataset.key);
      if (e) eventInfo(e);
      break;
    }
    case "parallel-event": {
      const e=findEvent(button.dataset.key);if(!e||e.cancelled||page==='base')break;
      eventPanel(null,mobileDay,null,null,{title:'',type:'study',subject:e.subject||e.title,note:'',date:e.date,startTime:e.startTime,endTime:e.endTime,color:COLORS[1]});
      const notice=document.createElement('p');notice.className='notice';notice.textContent='與「'+e.title+'」同時進行。儲存時請確認重疊時段，兩筆事項將並排顯示，原課程保留。';document.querySelector('#event-form').prepend(notice);break;
    }
    case "modify-event": {
      const e=findEvent(button.dataset.key); if(e)eventPanel(e); break;
    }
    case "toggle-event-complete": {
      const e=findEvent(button.dataset.key);if(!e||e.cancelled||page==='base')break;
      const next=structuredClone(state),completed=!e.completed,now=new Date().toISOString();
      if(e.baseId){
        const override=next.overrides.find(o=>o.targetCourseId===e.baseId&&o.weekNumber===e.weekNumber);
        if(override){override.changes={...override.changes,completed};override.updatedAt=now;}
        else next.overrides.push({id:uid(),semesterId:s.id,weekNumber:e.weekNumber,targetCourseId:e.baseId,action:'modify',changes:{completed},createdAt:now,updatedAt:now});
      }else if(e.kind==='add'){
        const override=next.overrides.find(o=>o.id===e.id);if(!override)break;
        override.changes={...override.changes,completed};override.updatedAt=now;
      }else{
        const event=next.events.find(x=>x.id===e.id);if(!event)break;
        event.completed=completed;event.updatedAt=now;
      }
      const pending=commit(next,completed?'已標記完成':'已改為未完成');
      eventInfo({...e,completed});
      await pending;
      if(dialog.open){const updated=findEvent(e.key);if(updated)eventInfo(updated);}
      break;
    }
    case "info-cancel": {
      const e=findEvent(button.dataset.key);if(e){eventPanel(e);await handleAction({dataset:{action:'cancel-course',id:e.baseId}});}break;
    }
    case "mobile-menu": {
      const opened=document.body.classList.toggle('menu-open');
      button.setAttribute('aria-expanded',String(opened));
      break;
    }
    case "day":
      mobileDay = Number(button.dataset.day);
      render();
      break;
    case "jump-week":
      navigateWeek(Number(button.dataset.week));
      break;
    case "prev-week":
      navigateWeek(week() - 1);
      break;
    case "next-week":
      navigateWeek(week() + 1);
      break;
    case "today": {
      const w = weekOf(s, localToday());
      if (!withinPeriod(s,localToday()) || w < 1 || w > totalWeeks(s.mode, s.startDate, s.endDate)) toast("今天不在這個學期範圍內。");
      else {
        mobileDay = (new Date().getDay() + 6) % 7;
        navigateWeek(w);
      }
      break;
    }
    case "export":
      download(repo.export(state), `semester-planner-${localToday()}.json`);
      break;
    case "raw-export":
      download(legacyRepo?.readRaw() || "", "semester-planner-original.json");
      toast("已下載原始資料，請保留此備份。");
      break;
    case "clear":
      if (
        confirm(
          "確定清除所有學期、課表、待辦、複習進度及專注計時資料？此操作無法復原。",
        )
      )
        commit(emptyState(), "所有資料已清除");
      break;
    case "delete-semester": {
      const id = button.dataset.id;
      if (
        !confirm(
          `確定刪除「${s.name}」？將一併刪除 ${state.courses.filter((c) => c.semesterId === id).length} 堂固定課、${state.overrides.filter((o) => o.semesterId === id).length} 筆單週變更及 ${state.events.filter((e) => e.semesterId === id).length} 筆個人事項，以及相關每日待辦及複習進度，無法復原。`,
        )
      )
        break;
      const next = structuredClone(state);
      for (const k of ["semesters", "courses", "overrides", "events"])
        next[k] = next[k].filter((x) =>
          k === "semesters" ? x.id !== id : x.semesterId !== id,
        );
      if(next.weeklyPlans) next.weeklyPlans=next.weeklyPlans.filter(p=>p.semesterId!==id);
      if(next.recurringTasks)next.recurringTasks=next.recurringTasks.filter(t=>t.semesterId!==id);
      if(next.recurringProgress)next.recurringProgress=next.recurringProgress.filter(p=>p.semesterId!==id);
      if(next.todos) next.todos = next.todos.filter(t => t.semesterId !== id);
      if(next.reviewSubjects) next.reviewSubjects=next.reviewSubjects.filter(t=>t.semesterId!==id);

      next.selectedSemesterId = next.semesters[0]?.id || null;
      next.selectedWeek = 1;
      page = "week";
      if (await commit(next, "學期已刪除")) dialog.close();
      break;
    }
    case "cancel-course": {
      const form = document.querySelector("#event-form");
      if (form.elements.scope.value !== "week") {
        errorForm("本週停課只適用於「僅修改目前週次」，請先切換作用範圍。");
        break;
      }
      if (
        !confirm(
          `確定將這堂課在 Week ${week()} 設為停課？其他週不受影響，可隨時恢復。`,
        )
      )
        break;
      const next = structuredClone(state),
        c = button.dataset.id,
        now = new Date().toISOString();
      next.overrides = next.overrides.filter(
        (o) => !(o.targetCourseId === c && o.weekNumber === week()),
      );
      next.overrides.push({
        id: uid(),
        semesterId: s.id,
        weekNumber: week(),
        targetCourseId: c,
        action: "cancel",
        createdAt: now,
        updatedAt: now,
      });
      if (await commit(next, "已設定本週停課")) dialog.close();
      break;
    }
    case "restore": {
      if (!confirm("確定移除此週變更並恢復固定課表？只會刪除此筆單週覆寫。"))
        break;
      const next = {
        ...state,
        overrides: state.overrides.filter((o) => o.id !== button.dataset.id),
      };
      if (checkConflicts(next, s) && (await commit(next, "已恢復固定課表")))
        dialog.close();
      break;
    }
    case "delete-event": {
      const e = findEvent(button.dataset.key);
      if (!e) break;
      const count = state.overrides.filter(
        (o) => o.targetCourseId === e.baseId,
      ).length;
      if (
        !confirm(
          e.baseId
            ? `確定刪除此固定課程？會影響所有適用週次，並刪除 ${count} 筆相關單週變更，無法復原。`
            : "確定刪除此事項？此操作無法復原。",
        )
      )
        break;
      const next = structuredClone(state);
      if (e.baseId) {
        next.courses = next.courses.filter((c) => c.id !== e.baseId);
        next.overrides = next.overrides.filter(
          (o) => o.targetCourseId !== e.baseId,
        );
      } else if (e.kind === "add")
        next.overrides = next.overrides.filter((o) => o.id !== e.id);
      else next.events = next.events.filter((x) => x.id !== e.id);
      if (await commit(next, "已刪除")) dialog.close();
      break;
    }
  }
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-action]");
  if (button) handleAction(button);
  const slot = e.target.closest(".slot");
  if (slot && !slot.disabled && !saving && e.detail === 0) {
    const start =
      minutes(semester().dayStartTime) + Number(slot.dataset.slot) * 30;
    eventPanel(null, Number(slot.dataset.day), clock(start), clock(start + 30));
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id === "auth-form") {
    e.preventDefault();
    void submitAuth(e.target);
    return;
  }
  if (e.target.id === "semester-form") {
    e.preventDefault();
    saveSemester(e.target);
  }
  if (e.target.id === "event-form") {
    e.preventDefault();
    saveEvent(e.target);
  }
});
document.addEventListener("change", (e) => {
  if(e.target.matches('#event-form [name="type"], #event-form [name="courseCategory"]'))updateActivityFields();
  if(e.target.id==='analysis-scope'){analysisScope=e.target.value;render();}
  if(e.target.id==='analysis-week'){state={...state,selectedWeek:Number(e.target.value)};render();}
  const form = e.target.closest("#semester-form");
  if (form) updateSemesterPreview(form);
  if (e.target.id === "semester-select") {
    page = "week";
    commit(
      { ...state, selectedSemesterId: e.target.value, selectedWeek: 1 },
      "",
    );
  }
  if (e.target.id === "import-file") void importFile(e.target.files[0]);
  if (e.target.name === "date" && e.target.closest("#event-form"))
    document.querySelector("#event-week").textContent =
      `Week ${weekOf(semester(), e.target.value)} · ${e.target.value}`;
});
function paintSelection() {
  document
    .querySelectorAll(".slot.selecting")
    .forEach((x) => x.classList.remove("selecting"));
  if (!drag) return;
  document.querySelectorAll(`.slot[data-day="${drag.day}"]`).forEach((x) => {
    const i = Number(x.dataset.slot);
    if (
      i >= Math.min(drag.start, drag.end) &&
      i <= Math.max(drag.start, drag.end)
    )
      x.classList.add("selecting");
  });
}
document.addEventListener("pointerdown", (e) => {
  const slot = e.target.closest(".slot");
  if (!slot || slot.disabled || saving || e.button !== 0) return;
  if (e.pointerType === "mouse") e.preventDefault();
  drag = {
    day: Number(slot.dataset.day),
    start: Number(slot.dataset.slot),
    end: Number(slot.dataset.slot),
    touch: e.pointerType !== "mouse",
    x: e.clientX,
    y: e.clientY,
  };
  paintSelection();
});
document.addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (drag.touch && (Math.abs(e.clientY - drag.y) > 12 || Math.abs(e.clientX - drag.x) > 12)) {
    drag = null;
    paintSelection();
    return;
  }
  const slot = document
    .elementFromPoint(e.clientX, e.clientY)
    ?.closest(".slot");
  if (slot && Number(slot.dataset.day) === drag.day) {
    drag.end = Number(slot.dataset.slot);
    paintSelection();
  }
});
document.addEventListener("pointerup", (e) => {
  if (!drag) return;
  const d = drag;
  drag = null;
  paintSelection();
  if (!document.elementFromPoint(e.clientX, e.clientY)?.closest(".day-column"))
    return;
  const start =
      minutes(semester().dayStartTime) + Math.min(d.start, d.end) * 30,
    end =
      minutes(semester().dayStartTime) + (Math.max(d.start, d.end) + 1) * 30;
  eventPanel(null, d.day, clock(start), clock(end));
});
document.addEventListener("pointercancel", () => {
  drag = null;
  paintSelection();
});
void bootstrap();
if (document.modelContext?.registerTool) {
  try {
    Promise.resolve(
      document.modelContext.registerTool({
        name: "read_current_week",
        title: "檢視本週課表",
        description: "讀取目前學期所選週次的課程與個人安排，不修改資料。",
        inputSchema: {
          type: "object",
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        execute(input) {
          if (!input || Object.keys(input).length) throw Error("不接受參數。");
          const s = semester();
          return s
            ? {
                semester: s.name,
                week: week(),
                dates: weekDates(s, week()),
                events: deriveWeek(state, s, week()),
              }
            : { semester: null };
        },
      }),
    ).catch(() => {});
  } catch {}
}

setupFreeTime({getState:()=>state,commit});
const addReviewTodo=setupTodos({getState:()=>state,getSemester:semester,commit,render,showPanel,dialog,isSaving:()=>saving});

function periodCards(current) {
  return '<section class="period-switch" aria-label="切換學期或假期"><div class="period-heading">我的規劃</div><div class="period-list">' + state.semesters.map(s => {
    const label = s.mode === 'summer' ? '暑假' : s.mode === 'winter' ? '寒假' : '學期 · ' + s.mode + ' 週';
    const symbol = s.mode === 'summer' ? '☀' : s.mode === 'winter' ? '❄' : '▦';
    const end = isVacation(s) ? s.endDate : weekDates(s,s.totalWeeks)[6];
    const selected = s.id === current.id;
    return '<button type="button" class="period-card ' + (isVacation(s) ? s.mode : 'term') + '" data-action="switch-period" data-id="' + s.id + '" aria-pressed="' + selected + '"><span class="period-type"><span aria-hidden="true">' + symbol + '</span> ' + label + '<span class="period-current">' + (selected ? '✓ 使用中' : '') + '</span></span><strong>' + esc(s.name) + '</strong><span class="period-dates">' + s.startDate.replaceAll('-','/') + ' – ' + end.replaceAll('-','/') + '</span></button>';
  }).join('') + '</div><button class="period-new" data-action="new-semester">＋ 新增學期／假期</button></section>';
}

function eventInfo(e) {
 const category=e.baseId?COURSE_CATEGORIES[e.courseCategory||'school']:TYPES[e.type];
 const todos=(state.todos||[]).filter(t=>t.semesterId===semester().id&&t.date===e.date&&t.eventKey===e.key);
 showPanel('安排資訊', '<article class="event-info"><span class="pill">'+esc(category)+' · '+(e.cancelled?'本週停課':e.kind==='modify'?'本週已修改':'已安排')+'</span><h2>'+esc(e.title)+'</h2><dl><dt>日期／週次</dt><dd>'+esc(e.date)+' · Week '+(e.weekNumber||week())+'</dd><dt>時間</dt><dd>'+displayTime(e.startTime)+' – '+displayTime(e.endTime)+'</dd><dt>地點</dt><dd>'+esc(e.room||'未填寫')+'</dd><dt>教師</dt><dd>'+esc(e.teacher||'未填寫')+'</dd><dt>科目</dt><dd>'+esc(e.subject||'未填寫')+'</dd><dt>備註</dt><dd class="preserve-lines">'+esc(e.note||'無')+'</dd><dt>完成狀態</dt><dd>'+(e.completed?'已完成':'未完成')+'</dd></dl>'+ (todos.length?'<h3>相關待辦</h3><ul>'+todos.map(t=>'<li>'+(t.completed?'✓ ':'○ ')+esc(t.title)+'</li>').join('')+'</ul>':'')+'<div class="actions">'+(e.baseId&&page!=='base'&&!e.cancelled?btn('本週停課','info-cancel','danger','data-key="'+e.key+'"'):'')+(page!=='base'&&!e.cancelled?btn(e.completed?'改為未完成':'✓ 標記完成','toggle-event-complete','primary','data-key="'+e.key+'" aria-pressed="'+!!e.completed+'"'):'')+((e.baseId||e.type==='course')&&page!=='base'&&!e.cancelled?btn('＋ 同時做另一件事','parallel-event','','data-key="'+e.key+'"'):'')+btn('修改／改時間','modify-event','','data-key="'+e.key+'"')+'</div>'+(e.overrideId&&e.baseId?btn('恢復固定課表','restore','full','data-id="'+e.overrideId+'"'):'')+'</article>');
}
setupWeekly({getState:()=>state,getSemester:semester,commit,render,showPanel,dialog,isSaving:()=>saving});
setupRecurring({getState:()=>state,getSemester:semester,getDate:()=>weekDates(semester(),week())[mobileDay],commit,showPanel,dialog,isSaving:()=>saving,schedule:(task,deadlineDate,w)=>{page='week';render();const s=semester(),date=weekDates(s,w)[mobileDay];eventPanel(null,mobileDay,null,null,{title:task.title,type:task.type,note:task.note,date:withinPeriod(s,date)?date:deadlineDate,startTime:s.dayStartTime,endTime:clock(Math.min(minutes(s.dayStartTime)+Math.min(Math.ceil(task.remaining/30)*30,minutes(s.dayEndTime)-minutes(s.dayStartTime)),2880)),color:COLORS[1],recurringTaskId:task.id,recurringWeek:w,deadlineDate,deadlineTime:task.dueTime,duration:task.duration,planned:task.planned,remaining:task.remaining});}});
// Horizontal touch gestures change the visible day; vertical gestures remain native scrolling.
let daySwipe=null, suppressCalendarClickUntil=0;
document.addEventListener('pointerdown',e=>{
 if(e.pointerType==='mouse'||currentCalendarMode()!=='day'||dialog.open||!e.target.closest('.calendar-scroll'))return;
 daySwipe={x:e.clientX,y:e.clientY,time:performance.now()};
},true);
document.addEventListener('pointerup',e=>{
 const start=daySwipe;daySwipe=null;if(!start)return;
 const dx=e.clientX-start.x,dy=e.clientY-start.y;
 if(Math.abs(dx)<65||Math.abs(dx)<Math.abs(dy)*1.6||performance.now()-start.time>1000)return;
 drag=null;paintSelection();e.preventDefault();e.stopImmediatePropagation();suppressCalendarClickUntil=performance.now()+450;
 const s=semester(),direction=dx<0?1:-1;let d=mobileDay,w=week();
 for(let i=0;i<7;i++){
  d+=direction;
  if(d>6){d=0;if(page!=='base')w++;}
  if(d<0){d=6;if(page!=='base')w--;}
  if(w<1||w>s.totalWeeks){toast('已到規劃期間的邊界');return;}
  if(page==='base'||withinPeriod(s,weekDates(s,w)[d])){const y=window.scrollY;mobileDay=d;state={...state,selectedWeek:w};render();window.scrollTo(0,y);return;}
 }
},true);
document.addEventListener('pointercancel',()=>{daySwipe=null;},true);
document.addEventListener('click',e=>{if(performance.now()<suppressCalendarClickUntil&&e.target.closest('.calendar-scroll')){e.preventDefault();e.stopImmediatePropagation();}},true);
function openToday(){
 const selection=todaySelection(state,localToday());
 if(!selection)return;
 state={...state,selectedSemesterId:selection.selectedSemesterId,selectedWeek:selection.selectedWeek};
 mobileDay=selection.day;
 page='week';
}

function openWidgetLink(){
 const params=new URLSearchParams(location.search),id=params.get('todo');
 const date=params.get('date');
 if(params.get('view')==='week'&&date&&/^\d{4}-\d{2}-\d{2}$/.test(date)){const selection=todaySelection(state,date);if(selection){state={...state,selectedSemesterId:selection.selectedSemesterId,selectedWeek:selection.selectedWeek};mobileDay=selection.day;page='week';render();}params.delete('date');params.delete('view');history.replaceState(null,'',location.pathname+(params.size?'?'+params.toString():'')+location.hash);return;}
 if(!id&&params.get('view')!=='todos')return;
 const todo=state.todos?.find(t=>t.id===id);
 if(todo){state={...state,selectedSemesterId:todo.semesterId,selectedWeek:todo.date?weekOf(state.semesters.find(s=>s.id===todo.semesterId),todo.date):1};selectTodoDate(todo.date);}
 page='todos';render();
 if(todo)document.querySelector(`[data-todo="view"][data-id="${todo.id}"]`)?.click();
 else if(id)toast('找不到這項待辦，可能已移除或屬於另一個帳號。');
 params.delete('view');params.delete('todo');history.replaceState(null,'',location.pathname+(params.size?'?'+params.toString():'')+location.hash);
}

setupCustomHolidays({getState:()=>state,getDate:()=>weekDates(semester(),week())[mobileDay],commit,showPanel,dialog,isSaving:()=>saving});

setupReview({getState:()=>state,getSemester:semester,commit,render,showPanel,dialog,isSaving:()=>saving,addTodo:seed=>addReviewTodo(seed),schedule:(subject,unit)=>{const s=semester(),dates=weekDates(s,week()),date=withinPeriod(s,dates[mobileDay])?dates[mobileDay]:dates.find(d=>withinPeriod(s,d));page='week';render();eventPanel(null,mobileDay,null,null,{title:unit.title,type:'study',subject:subject.name,note:unit.note,date,startTime:s.dayStartTime,endTime:clock(Math.min(minutes(s.dayStartTime)+30,2880)),color:COLORS[1]});}});
setupStudyTimer({getState:()=>state,getSemester:semester,commit,showPanel,dialog,isSaving:()=>saving});

setupFocusCatalog({getState:()=>state,commit,render,showPanel,dialog,isSaving:()=>saving});
