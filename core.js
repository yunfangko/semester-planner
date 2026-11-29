/** @typedef {import('./models.js').Semester} Semester */
/** @typedef {import('./models.js').State} State */
/** @typedef {import('./models.js').DerivedEvent} DerivedEvent */
export const TYPES = {
  course: "課程",
  study: "讀書",
  assignment: "作業",
  exam: "考試",
  activity: "活動",
  work: "打工",
  sport: "運動",
  certification: "證照",
  preparation: "備課",
  commute: "通勤",
  meal: "用餐",
  rest: "休息",
  other: "其他",
};
export const COLORS = ["#2563eb", "#ea580c", "#475569", "#0e7490", "#6d5bb5", "#a16207", "#15803d", "#dc2626"];
export const COURSE_CATEGORIES = {school:'學校上課',tutoring:'補習',sport:'運動',work:'打工'};
export const uid = () => globalThis.crypto.randomUUID();
/** @param {string} t */
export const minutes = (t) =>
  Number(t.split(":")[0]) * 60 + Number(t.split(":")[1]);
/** @param {number} m */
export const clock = (m) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** Extended-hour storage is anchored to the planner date. */
export const displayTime = (t) =>
  minutes(t) < 1440 ? t : `隔日 ${clock(minutes(t) - 1440)}`;
/** @param {Date} d */
export const iso = (d) => d.toISOString().slice(0, 10);
/** @param {string} d */
export const dateValue = (d) => new Date(`${d}T00:00:00Z`);
/** @param {string} d @param {number} n */
export const addDays = (d, n) =>
  iso(new Date(dateValue(d).getTime() + n * 86400000));
/** @param {string} date */
export function monday(date) {
  const d = dateValue(date);
  return addDays(date, -((d.getUTCDay() + 6) % 7));
}
export const isVacation = (s) => ['summer', 'winter'].includes(s.mode);
export const withinPeriod = (s, date) => !isVacation(s) || (date >= s.startDate && date <= s.endDate);
/** @param {string} mode @param {string} [startDate] @param {string} [endDate] @returns {number} */
export const totalWeeks = (mode, startDate, endDate) => ['summer','winter'].includes(mode)
  ? (validDate(startDate) && validDate(endDate) ? Math.floor((dateValue(endDate).getTime()-dateValue(monday(startDate)).getTime())/604800000)+1 : 0)
  : (mode === '16' ? 16 : 18);
/** @param {Semester} s @param {number} w */
export const weekStart = (s, w) => addDays(monday(s.startDate), (w - 1) * 7);
/** @param {Semester} s @param {number} w */
export const weekDates = (s, w) =>
  Array.from({ length: 7 }, (_, i) => addDays(weekStart(s, w), i));
/** @param {Semester} s @param {string} date */
export const weekOf = (s, date) =>
  Math.floor(
    (dateValue(date).getTime() - dateValue(monday(s.startDate)).getTime()) /
      604800000,
  ) + 1;
/** @param {Semester} s @param {number} w */
export const isIndependent = (s, w) => s.mode === "16+2" && w >= 17;
/** @param {Semester} s */
export const generalWeeks = (s) => isVacation(s) ? [] :
  Array.from(
    { length: s.mode === "16+2" ? 16 : totalWeeks(s.mode, s.startDate, s.endDate) },
    (_, i) => i + 1,
  );
export const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const validDate = (d) =>
  typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !Number.isNaN(dateValue(d).getTime()) &&
  iso(dateValue(d)) === d;
export const validTime = (t) =>
  typeof t === "string" &&
  (/^(?:[0-3]\d|4[0-7]):(?:00|30)$/.test(t) || t === "48:00");
export function validateTime(start, end) {
  if (!validTime(start) || !validTime(end) || minutes(end) <= minutes(start))
    throw Error("請使用 30 分鐘整點，且結束時間必須晚於開始時間。");
}
/** Whole configured day window, not a countdown; overlapping intervals count once.
 * @param {State} state @param {string} date @param {string} startTime @param {string} endTime */
export function unplannedTime(state,date,startTime,endTime) {
  validateTime(startTime,endTime);
  const start=minutes(startTime),end=minutes(endTime),anchor=dateValue(date).getTime();
  const intervals=[];
  for(const s of state.semesters){
    const w=weekOf(s,date);
    for(let n=Math.max(1,w-1);n<=Math.min(s.totalWeeks,w+1);n++){
      for(const e of deriveWeek(state,s,n)){
        if(e.cancelled)continue;
        const offset=(dateValue(e.date).getTime()-anchor)/60000;
        const a=Math.max(start,offset+minutes(e.startTime)),b=Math.min(end,offset+minutes(e.endTime));
        if(b>a)intervals.push([a,b]);
      }
    }
  }
  const union=list=>{list.sort((a,b)=>a[0]-b[0]);let used=0,last=start;for(const [a,b] of list){if(b>last){used+=b-Math.max(a,last);last=b;}}return used;};
  const planned=union(intervals);
  for(const item of state.dayWindows?.find(d=>d.date===date)?.exclusions||[]){
    const a=Math.max(start,minutes(item.startTime)),b=Math.min(end,minutes(item.endTime));if(b>a)intervals.push([a,b]);
  }
  const used=union(intervals);
  return {total:end-start,planned,excluded:used-planned,free:end-start-used};
}
/** Whole logical week's configured windows, merged on actual dates to avoid midnight double counting.
 * @param {State} state @param {Semester} semester @param {number} w */
export function weeklyUnplannedTime(state,semester,w){
 const dates=weekDates(semester,w).filter(d=>withinPeriod(semester,d));
 const merge=list=>{const result=[];for(const [a,b] of list.sort((a,b)=>a[0]-b[0])){const last=result.at(-1);if(last&&a<=last[1])last[1]=Math.max(last[1],b);else result.push([a,b]);}return result;};
 const windows=[],exclusions=[];
 for(const date of dates){const setting=state.dayWindows?.find(d=>d.date===date),startTime=setting?.startTime||semester.dayStartTime,endTime=setting?.endTime||semester.dayEndTime;validateTime(startTime,endTime);const base=dateValue(date).getTime()/60000,a=base+minutes(startTime),b=base+minutes(endTime);windows.push([a,b]);for(const x of setting?.exclusions||[]){const start=Math.max(a,base+minutes(x.startTime)),end=Math.min(b,base+minutes(x.endTime));if(end>start)exclusions.push([start,end]);}}
 const ranges=merge(windows),scheduled=[];
 for(const s of state.semesters){const weeks=new Set();for(const date of dates){const week=weekOf(s,date);for(let n=Math.max(1,week-1);n<=Math.min(s.totalWeeks,week+1);n++)weeks.add(n);}for(const n of weeks)for(const e of deriveWeek(state,s,n)){if(e.cancelled)continue;const base=dateValue(e.date).getTime()/60000,a=base+minutes(e.startTime),b=base+minutes(e.endTime);for(const [start,end] of ranges){const left=Math.max(start,a),right=Math.min(end,b);if(right>left)scheduled.push([left,right]);}}}
 const size=list=>merge(list).reduce((sum,[a,b])=>sum+b-a,0);
 const total=size(ranges),planned=size(scheduled),used=size([...scheduled,...exclusions]);
 return {total,planned,excluded:used-planned,free:total-used,days:dates.length};
}
export function validateSemester(s) {
  if (!s.name?.trim()) throw Error("請填寫學期名稱。");
  if (!validDate(s.startDate)) throw Error("開學日格式無效。");
  if (!["16", "16+2", "18", "summer", "winter"].includes(s.mode)) throw Error("學期制度無效。");
  if (isVacation(s) && (!validDate(s.endDate) || s.endDate < s.startDate || totalWeeks(s.mode,s.startDate,s.endDate) > 54)) throw Error('請選擇有效的假期起訖日期，最長 54 週。');
  validateTime(s.dayStartTime, s.dayEndTime);
  if (minutes(s.dayStartTime) >= 1440)
    throw Error("每日開始時間須在當日 00:00～23:30。");
  for (const key of ["midtermWeeks", "finalWeeks"]) {
    if (
      s[key] !== undefined &&
      (!Array.isArray(s[key]) ||
        new Set(s[key]).size !== s[key].length ||
        s[key].some(
          (w) => !Number.isInteger(w) || w < 1 || w > totalWeeks(s.mode, s.startDate, s.endDate),
        ))
    )
      throw Error("期中／期末週必須是學期範圍內的不重複週次。");
  }
}
/** @param {Semester} s @param {number} week */
export function examLabels(s, week) {
  return [
    ...(s.midtermWeeks?.includes(week) ? ["期中週"] : []),
    ...(s.finalWeeks?.includes(week) ? ["期末週"] : []),
  ];
}
// Pure selector: templates are never expanded into stored weekly duplicates.
/** @param {State} state @param {Semester} semester @param {number} w @returns {DerivedEvent[]} */
export function deriveWeek(state, semester, w) {
  const dates = weekDates(semester, w),
    overrides = state.overrides.filter(
      (o) => o.semesterId === semester.id && o.weekNumber === w,
    );
  /** @type {DerivedEvent[]} */
  const events = state.courses
    .filter((c) => c.semesterId === semester.id && c.activeWeeks.includes(w))
    .map((c) => {
      const o = overrides.find(
        (o) => o.targetCourseId === c.id && o.action !== "add",
      );
      /** @type {DerivedEvent} */
      const result = {
        ...c,
        date: dates[c.weekday - 1],
        type: "course",
        kind: "base",
        key: `base:${c.id}`,
        baseId: c.id,
        weekNumber: w,
        cancelled: false,
        overrideId: null,
      };
      if (o?.action === "cancel")
        return { ...result, cancelled: true, kind: "cancel", overrideId: o.id };
      if (o?.action === "modify")
        return {
          ...result,
          ...o.changes,
          kind: "modify",
          overrideId: o.id,
          key: `base:${c.id}`,
          baseId: c.id,
        };
      return result;
    });
  for (const o of overrides.filter((o) => o.action === "add"))
    events.push(
      /** @type {DerivedEvent} */ ({
        ...o.changes,
        id: o.id,
        semesterId: semester.id,
        weekNumber: w,
        kind: "add",
        key: `add:${o.id}`,
        overrideId: o.id,
      }),
    );
  return [
    ...events,
    ...state.events
      .filter((e) => e.semesterId === semester.id && e.weekNumber === w)
      .map((e) => ({ ...e, kind: "personal", key: `personal:${e.id}` })),
  ];
}
/** @param {DerivedEvent} a @param {DerivedEvent} b */
export const overlaps = (a, b) =>
  !a.cancelled &&
  !b.cancelled &&
  dateValue(a.date).getTime() + minutes(a.startTime) * 60000 <
    dateValue(b.date).getTime() + minutes(b.endTime) * 60000 &&
  dateValue(b.date).getTime() + minutes(b.startTime) * 60000 <
    dateValue(a.date).getTime() + minutes(a.endTime) * 60000;
/** @param {DerivedEvent[]} events @returns {[DerivedEvent,DerivedEvent][]} */
export function conflicts(events) {
  const pairs = [];
  for (let i = 0; i < events.length; i++)
    for (let j = i + 1; j < events.length; j++)
      if (overlaps(events[i], events[j])) pairs.push([events[i], events[j]]);
  return pairs;
}
/** @param {State} state @param {Semester} s */
export function allConflicts(state, s) {
  const entries=Array.from({ length: totalWeeks(s.mode, s.startDate, s.endDate) }, (_, i) =>
      deriveWeek(state, s, i + 1),
    ).flat().filter(e=>!e.cancelled).map(e=>({e,start:dateValue(e.date).getTime()+minutes(e.startTime)*60000,end:dateValue(e.date).getTime()+minutes(e.endTime)*60000})).sort((a,b)=>a.start-b.start);
  const pairs=[];
  let active=[];
  for(const current of entries){active=active.filter(e=>e.end>current.start);for(const other of active) if(overlaps(other.e,current.e)) pairs.push([other.e,current.e]);active.push(current);}
  return pairs;
}
/** Project actual time onto a day column, including spillover from neighboring dates. */
export function eventsForDay(events, date, start, end) {
  return events
    .filter((e) => !e.cancelled)
    .map((e) => {
      const shift =
        (dateValue(e.date).getTime() - dateValue(date).getTime()) / 60000;
      return {
        ...e,
        displayStart: Math.max(start, minutes(e.startTime) + shift),
        displayEnd: Math.min(end, minutes(e.endTime) + shift),
        continued: e.date !== date,
      };
    })
    .filter((e) => e.displayStart < e.displayEnd);
}
// Interval groups share a lane count; every overlapping block stays reachable.
export function layoutEvents(events) {
  const sorted = events
    .filter((e) => !e.cancelled)
    .toSorted(
      (a, b) =>
        (a.displayStart ?? minutes(a.startTime)) -
        (b.displayStart ?? minutes(b.startTime)),
    );
  const out = [];
  let group = [],
    end = -1;
  const flush = () => {
    const lanes = [];
    for (const e of group) {
      let lane = lanes.findIndex(
        (t) => t <= (e.displayStart ?? minutes(e.startTime)),
      );
      if (lane < 0) lane = lanes.length;
      lanes[lane] = e.displayEnd ?? minutes(e.endTime);
      out.push({ ...e, lane });
    }
    for (const e of out.slice(-group.length)) e.lanes = lanes.length;
    group = [];
  };
  for (const e of sorted) {
    if (group.length && (e.displayStart ?? minutes(e.startTime)) >= end) {
      flush();
      end = -1;
    }
    group.push(e);
    end = Math.max(end, e.displayEnd ?? minutes(e.endTime));
  }
  if (group.length) flush();
  return out;
}
/** @returns {State} */
export const emptyState = () => ({
  schemaVersion: 1,
  semesters: [],
  courses: [],
  overrides: [],
  events: [],
  selectedSemesterId: null,
  selectedWeek: 1,
});
/** Validates untrusted JSON before accepting it as application state. @param {any} value @returns {State} */
export function validateState(value) {
  const fail = (message) => {
    throw Error(`匯入資料無效：${message}`);
  };
  if (!value || value.schemaVersion !== 1) fail("不支援的 schema version。");
  if (value.todos !== undefined && !Array.isArray(value.todos)) fail("待辦必須是陣列。");
  if(value.weeklyPlans !== undefined && !Array.isArray(value.weeklyPlans)) fail('週計畫格式無效。');
  for (const k of ["semesters", "courses", "overrides", "events"])
    if (!Array.isArray(value[k])) fail(`${k} 必須是陣列。`);
  const text = (v, required = false) =>
    typeof v === "string" &&
    v.length <= 10000 &&
    (!required || v.trim().length > 0);
  const ids = new Set();
  if(value.customHolidays!==undefined){if(!Array.isArray(value.customHolidays))fail('自訂假日格式無效。');const dates=new Set();for(const h of value.customHolidays){if(!h||!validDate(h.date)||dates.has(h.date)||!text(h.name,true)||h.name.length>80)fail('自訂假日日期或名稱無效。');dates.add(h.date);}}
  for (const k of ["semesters", "courses", "overrides", "events"])
    for (const x of value[k]) {
      if (
        !x ||
        !text(x.id, true) ||
        !/^[A-Za-z0-9_-]{1,100}$/.test(x.id) ||
        ids.has(x.id)
      )
        fail("資料 ID 遺失、格式無效或重複。");
      ids.add(x.id);
    }
  for (const s of value.semesters) {
    validateSemester(s);
    if (s.totalWeeks !== totalWeeks(s.mode, s.startDate, s.endDate)) fail("總週數不一致。");
  }
  const semester = (x) => {
    const s = value.semesters.find((s) => s.id === x.semesterId);
    if (!s) fail("找不到對應學期。");
    return s;
  };
  if(value.reviewSubjects!==undefined){
    if(!Array.isArray(value.reviewSubjects)||value.reviewSubjects.length>100)fail('複習科目最多 100 科。');
    for(const subject of value.reviewSubjects){
      if(!subject||!text(subject.id,true)||!/^[A-Za-z0-9_-]{1,100}$/.test(subject.id)||ids.has(subject.id))fail('複習科目 ID 無效或重複。');
      ids.add(subject.id);semester(subject);
      if(!text(subject.name,true)||subject.name.length>80||!Array.isArray(subject.stages)||subject.stages.length<1||subject.stages.length>12||subject.stages.some(t=>!text(t,true)||t.length>20)||!Array.isArray(subject.units)||subject.units.length>500)fail('複習科目名稱、欄位或章節無效（進度欄位需為 1–12 欄）。');
      if(subject.groups!==undefined&&(!Array.isArray(subject.groups)||subject.groups.length>100))fail('章節群組最多 100 組。');
      const groupIds=new Set();
      for(const g of subject.groups||[]){if(!g||!text(g.id,true)||!/^[A-Za-z0-9_-]{1,100}$/.test(g.id)||ids.has(g.id)||!text(g.name,true)||g.name.length>80)fail('章節群組名稱或 ID 無效。');ids.add(g.id);groupIds.add(g.id);}
      for(const u of subject.units){
        if(!u||!text(u.id,true)||!/^[A-Za-z0-9_-]{1,100}$/.test(u.id)||ids.has(u.id)||!text(u.title,true)||u.title.length>120||!text(u.note)||u.note.length>3000||!Array.isArray(u.dates)||u.dates.length!==subject.stages.length||u.dates.some(d=>d!==null&&!validDate(d))||(u.groupId!==undefined&&!groupIds.has(u.groupId)))fail('複習章節或完成日期無效。');
        ids.add(u.id);
      }
    }
  }
  if(value.focusCategories!==undefined){if(!Array.isArray(value.focusCategories)||value.focusCategories.length>100)fail('計時類別最多 100 類。');for(const c of value.focusCategories){if(!c||!text(c.id,true)||!/^[A-Za-z0-9_-]{1,100}$/.test(c.id)||ids.has(c.id)||!text(c.name,true)||c.name.length>40||!/^#[0-9a-f]{6}$/i.test(c.color))fail('計時類別格式無效。');ids.add(c.id);}}
  if(value.focusItems!==undefined){if(!Array.isArray(value.focusItems)||value.focusItems.length>500)fail('計時項目最多 500 項。');for(const i of value.focusItems){if(!i||!text(i.id,true)||!/^[A-Za-z0-9_-]{1,100}$/.test(i.id)||ids.has(i.id)||!text(i.name,true)||i.name.length>80||(i.categoryId!==undefined&&!(value.focusCategories||[]).some(c=>c.id===i.categoryId)))fail('計時項目或類別無效。');ids.add(i.id);}}
  const timeNumber=v=>Number.isSafeInteger(v)&&v>=0;
  const studySubject=x=>{if(!x||!((value.focusItems||[]).some(i=>i.id===x.subjectId)||(value.reviewSubjects||[]).some(subject=>subject.id===x.subjectId&&subject.semesterId===x.semesterId)))fail('讀書計時科目無效。');};
  if(value.studyTimer!==undefined){const t=value.studyTimer;studySubject(t);if(!timeNumber(t.startedAt)||!timeNumber(t.elapsedMs)||(t.runningSince!==null&&(!timeNumber(t.runningSince)||t.runningSince<t.startedAt)))fail('讀書計時狀態無效。');}
  if(value.studySessions!==undefined){if(!Array.isArray(value.studySessions))fail('讀書計時紀錄格式無效。');for(const record of value.studySessions){studySubject(record);if(!text(record.id,true)||!/^[A-Za-z0-9_-]{1,100}$/.test(record.id)||ids.has(record.id)||!timeNumber(record.startedAt)||!timeNumber(record.endedAt)||record.endedAt<record.startedAt||!timeNumber(record.durationMs)||record.durationMs<=0||!text(record.note)||record.note.length>3000)fail('讀書計時紀錄無效。');ids.add(record.id);}}
  const recurringTodoKeys=new Set();
  for (const todo of value.todos || []) {
    if(todo.showInWidget!==undefined && typeof todo.showInWidget!=='boolean') fail('小工具顯示設定無效。');
    if (!todo || typeof todo !== 'object') fail('待辦格式無效。');
    const s = semester(todo);
    if (typeof todo.id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(todo.id) || ids.has(todo.id)) fail('待辦 ID 無效或重複。');
    ids.add(todo.id);
    if (!text(todo.title,true) || todo.title.length > 120 || !text(todo.note) || todo.note.length > 3000 || typeof todo.completed !== 'boolean') fail('待辦內容無效。');
    if (todo.date !== '' && (!validDate(todo.date) || !withinPeriod(s,todo.date) || weekOf(s,todo.date) < 1 || weekOf(s,todo.date) > s.totalWeeks)) fail('待辦日期超出範圍。');
    if (todo.date === '' && todo.eventKey) fail('無日期待辦不可連結時段。');
    if (todo.eventKey !== undefined && (typeof todo.eventKey !== 'string' || !/^(base|personal|add):[A-Za-z0-9_-]{1,100}$/.test(todo.eventKey))) fail('待辦連結格式無效。');
    if(todo.dueTime!==undefined&&(todo.date===''||!/^([01]\d|2[0-3]):(00|30)$/.test(todo.dueTime)))fail('待辦截止時間無效。');
    if(todo.recurringTaskId!==undefined||todo.recurringWeek!==undefined){
      const key=s.id+':'+todo.recurringTaskId+':'+todo.recurringWeek;
      if(!(value.recurringTasks||[]).some(t=>t.id===todo.recurringTaskId&&t.semesterId===s.id)||!Number.isInteger(todo.recurringWeek)||todo.recurringWeek<1||todo.recurringWeek>s.totalWeeks||recurringTodoKeys.has(key))fail('固定清單待辦連結無效或重複。');
      recurringTodoKeys.add(key);
    }
  }
  const week = (w, s) =>
    Number.isInteger(w) && w >= 1 && w <= totalWeeks(s.mode, s.startDate, s.endDate);
  if(value.dayWindows!==undefined){
    if(!Array.isArray(value.dayWindows))fail('當日時間設定無效。');
    const dates=new Set();
    for(const d of value.dayWindows){if(!d||!validDate(d.date)||dates.has(d.date))fail('當日日期無效或重複。');validateTime(d.startTime,d.endTime);if(minutes(d.startTime)>=1440)fail('當日開始時間須在午夜前。');dates.add(d.date);
      if(d.exclusions!==undefined){if(!Array.isArray(d.exclusions)||d.exclusions.length>30)fail('排除時段最多 30 項。');for(const x of d.exclusions){if(!x||!text(x.title,true)||x.title.length>80)fail('請填寫排除時段名稱（最多 80 字）。');validateTime(x.startTime,x.endTime);}}
    }
  }
  const planKeys=new Set();
  const recurringIds=new Set();
  if(value.recurringTasks!==undefined&&!Array.isArray(value.recurringTasks))fail('每週固定清單格式無效。');
  for(const t of value.recurringTasks||[]){semester(t);if(!t||!text(t.id,true)||!/^[A-Za-z0-9_-]{1,100}$/.test(t.id)||ids.has(t.id)||!text(t.title,true)||t.title.length>120||!text(t.note)||t.note.length>3000||!Object.hasOwn(TYPES,t.type)||!Number.isInteger(t.dueWeekday)||t.dueWeekday<1||t.dueWeekday>7||!/^([01]\d|2[0-3]):(00|30)$/.test(t.dueTime)||!Number.isInteger(t.duration)||t.duration<1||t.duration>10080)fail('每週固定事項無效。');ids.add(t.id);recurringIds.add(t.id);}
  if(value.recurringProgress!==undefined&&!Array.isArray(value.recurringProgress))fail('每週固定完成紀錄無效。');
  const progressKeys=new Set();
  for(const p of value.recurringProgress||[]){const s=semester(p),key=p.taskId+':'+p.weekNumber;if(!(value.recurringTasks||[]).some(t=>t.id===p.taskId&&t.semesterId===s.id)||!week(p.weekNumber,s)||typeof p.completed!=='boolean'||progressKeys.has(key))fail('每週固定完成紀錄無效。');progressKeys.add(key);}
  const recurringEventKeys=new Set();
  for(const e of value.events){if(e.recurringTaskId!==undefined){const s=semester(e),key=e.recurringTaskId+':'+e.recurringWeek;if(!(value.recurringTasks||[]).some(t=>t.id===e.recurringTaskId&&t.semesterId===s.id)||!week(e.recurringWeek,s))fail('每週固定事項排程連結無效。');recurringEventKeys.add(key);}}
  for(const p of value.weeklyPlans || []) {
    const s=semester(p),key=s.id+':'+p.weekNumber;
    if(!week(p.weekNumber,s) || planKeys.has(key) || !text(p.goal) || p.goal.length>3000 || !Array.isArray(p.tasks) || p.tasks.length>100) fail('週計畫內容無效。');
    planKeys.add(key);
    const taskIds=new Set();
    for(const t of p.tasks) {
      if(t && ((t.important!==undefined && typeof t.important!=='boolean') || (t.urgent!==undefined && typeof t.urgent!=='boolean'))) fail('任務重要與急迫設定無效。');
      if(!t || typeof t.id!=='string' || !/^[A-Za-z0-9_-]{1,100}$/.test(t.id) || taskIds.has(t.id) || !text(t.title,true) || t.title.length>120 || typeof t.completed!=='boolean') fail('週計畫任務無效。');
      if(t.note!==undefined && (!text(t.note) || t.note.length>3000)) fail('任務詳細內容無效。');
      taskIds.add(t.id);
    }
  }
  const event = (e, s, w) => {
    if(e.courseCategory!==undefined && !Object.hasOwn(COURSE_CATEGORIES,e.courseCategory)) fail('固定安排分類無效。');
    if (!text(e.title, true) || !Object.hasOwn(TYPES, e.type))
      fail("標題或類型無效。");
    validateTime(e.startTime, e.endTime);
    if (!/^#[0-9a-fA-F]{6}$/.test(e.color)) fail("顏色無效。");
    if (!validDate(e.date) || !withinPeriod(s, e.date) || weekOf(s, e.date) !== w)
      fail("日期與週次不一致。");
    for (const k of ["room", "teacher", "note", "subject"])
      if (e[k] !== undefined && !text(e[k])) fail(`${k} 無效。`);
    if (e.completed !== undefined && typeof e.completed !== "boolean")
      fail("完成狀態無效。");
  };
  for (const c of value.courses) {
    if(c.courseCategory!==undefined && !Object.hasOwn(COURSE_CATEGORIES,c.courseCategory)) fail('固定安排分類無效。');
    const s = semester(c);
    if (isVacation(s)) fail("假期不支援固定課表。");
    if (
      !text(c.title, true) ||
      !Number.isInteger(c.weekday) ||
      c.weekday < 1 ||
      c.weekday > 7
    )
      fail("固定課程內容無效。");
    validateTime(c.startTime, c.endTime);
    if (!/^#[0-9a-fA-F]{6}$/.test(c.color)) fail("課程顏色無效。");
    if (
      !Array.isArray(c.activeWeeks) ||
      !c.activeWeeks.length ||
      new Set(c.activeWeeks).size !== c.activeWeeks.length ||
      c.activeWeeks.some((w) => !week(w, s))
    )
      fail("適用週次無效。");
    for (const k of ["room", "teacher", "note", "subject"])
      if (c[k] !== undefined && !text(c[k])) fail(`${k} 無效。`);
  }
  const overrideKeys = new Set();
  for (const o of value.overrides) {
    const s = semester(o);
    if (isVacation(s)) fail("假期請使用個人事項，不使用固定課表覆寫。");
    if (
      !week(o.weekNumber, s) ||
      !["cancel", "modify", "add"].includes(o.action)
    )
      fail("單週修改格式無效。");
    const c = value.courses.find(
      (c) => c.id === o.targetCourseId && c.semesterId === s.id,
    );
    if (o.action !== "add") {
      if (!c || !c.activeWeeks.includes(o.weekNumber))
        fail("單週修改沒有有效的固定課程。");
      const key = `${c.id}:${o.weekNumber}`;
      if (overrideKeys.has(key)) fail("同課程同週有重複覆寫。");
      overrideKeys.add(key);
    }
    if (o.action === "modify" || o.action === "add") {
      if (!o.changes || typeof o.changes !== "object") fail("缺少變更內容。");
      const allowed = [
        "courseCategory",
        "title",
        "weekday",
        "startTime",
        "endTime",
        "room",
        "teacher",
        "color",
        "date",
        "note",
        "type",
        "subject",
        "completed",
      ];
      if (Object.keys(o.changes).some((k) => !allowed.includes(k)))
        fail("變更欄位無效。");
      event(
        {
          ...c,
          type: "course",
          date: c ? weekDates(s, o.weekNumber)[c.weekday - 1] : undefined,
          ...o.changes,
        },
        s,
        o.weekNumber,
      );
    }
  }
  for (const e of value.events) {
    const s = semester(e);
    if (!week(e.weekNumber, s)) fail("個人事項週次無效。");
    event(e, s, e.weekNumber);
  }
  if (
    value.selectedSemesterId !== null &&
    !value.semesters.some((s) => s.id === value.selectedSemesterId)
  )
    fail("所選學期不存在。");
  const selected = value.semesters.find(
    (s) => s.id === value.selectedSemesterId,
  );
  if (
    !Number.isInteger(value.selectedWeek) ||
    value.selectedWeek < 1 ||
    (selected && value.selectedWeek > totalWeeks(selected.mode, selected.startDate, selected.endDate))
  )
    fail("所選週次無效。");
  return structuredClone(value);
}
// Preserve relative week/day when the semester moves, and explicitly prune out-of-range items.
/** @param {State} state @param {Semester} old @param {Semester} next @returns {State} */
export function reconfigureSemester(state, old, next) {
  if (isVacation(old) !== isVacation(next)) throw Error('請另建假期或學期，以保留原有資料。');
  const result = structuredClone(state),
    delta =
      (dateValue(monday(next.startDate)).getTime() -
        dateValue(monday(old.startDate)).getTime()) /
      86400000,
    n = totalWeeks(next.mode, next.startDate, next.endDate);
  const adjusted = {
    ...next,
    midtermWeeks: (next.midtermWeeks || []).filter((w) => w <= n),
    finalWeeks: (next.finalWeeks || []).filter((w) => w <= n),
  };
  result.semesters = result.semesters.map((s) =>
    s.id === old.id ? adjusted : s,
  );
  result.events = result.events
    .filter((e) => e.semesterId !== old.id || e.weekNumber <= n)
    .map((e) =>
      e.semesterId === old.id ? { ...e, date: addDays(e.date, delta) } : e,
    ).filter((e) => e.semesterId !== old.id || withinPeriod(next, e.date));
  result.courses = result.courses
    .map((c) =>
      c.semesterId === old.id
        ? { ...c, activeWeeks: c.activeWeeks.filter((w) => w <= n) }
        : c,
    )
    .filter((c) => c.activeWeeks.length);
  result.overrides = result.overrides
    .filter(
      (o) =>
        o.semesterId !== old.id ||
        (o.weekNumber <= n &&
          (o.action === "add" ||
            result.courses.some(
              (c) =>
                c.id === o.targetCourseId &&
                c.activeWeeks.includes(o.weekNumber),
            ))),
    )
    .map((o) =>
      o.semesterId === old.id && o.changes?.date
        ? {
            ...o,
            changes: { ...o.changes, date: addDays(o.changes.date, delta) },
          }
        : o,
    );
  result.selectedWeek = Math.min(result.selectedWeek, n);
  if(result.weeklyPlans) result.weeklyPlans=result.weeklyPlans.filter(p=>p.semesterId!==old.id || p.weekNumber<=n);
  if(result.recurringProgress)result.recurringProgress=result.recurringProgress.filter(p=>p.semesterId!==old.id||p.weekNumber<=n);
  for(const e of result.events){if(e.semesterId===old.id&&e.recurringWeek>n){delete e.recurringTaskId;delete e.recurringWeek;}}
  if (result.todos) result.todos = result.todos.map(t => t.semesterId === old.id && t.date ? {...t,date:addDays(t.date,delta)} : t).filter(t => t.semesterId !== old.id || t.date === '' || (withinPeriod(next,t.date) && weekOf(next,t.date) <= n));
  for(const t of result.todos||[])if(t.semesterId===old.id&&t.recurringWeek>n){delete t.recurringTaskId;delete t.recurringWeek;}
  return result;
}
/** Planned durations for the selected logical week; overnight entries count once. */
export function weeklyTimeSummary(state, semester, weekNumber) {
 const totals={work:0,study:0,assignment:0,sport:0,certification:0,preparation:0};
 for(const event of deriveWeek(state,semester,weekNumber)) {
  if(event.cancelled) continue;
  const category=event.type==='course' && ['work','sport'].includes(event.courseCategory) ? event.courseCategory : event.type;
  if(Object.hasOwn(totals,category)) totals[category]+=minutes(event.endTime)-minutes(event.startTime);
 }
 return totals;
}
export function semesterTimeSummary(state,semester) {
 const totals=weeklyTimeSummary(state,semester,1);
 for(let week=2;week<=semester.totalWeeks;week++){
  const next=weeklyTimeSummary(state,semester,week);
  for(const key of Object.keys(totals))totals[key]+=next[key];
 }
 return totals;
}
export function todaySelection(state,today) {
 const contains=s=>withinPeriod(s,today)&&weekOf(s,today)>=1&&weekOf(s,today)<=s.totalWeeks;
 const s=state.semesters.find(s=>s.id===state.selectedSemesterId&&contains(s))||state.semesters.find(contains);
 if(!s)return null;
 return {selectedSemesterId:s.id,selectedWeek:weekOf(s,today),day:(new Date(today+'T00:00:00Z').getUTCDay()+6)%7};
}
