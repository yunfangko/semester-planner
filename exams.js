import {deriveWeek,dateValue,minutes,displayTime,addDays,clock} from './core.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function semesterExams(state,s) {
  return Array.from({length:s.totalWeeks},(_,i)=>deriveWeek(state,s,i+1)).flat()
    .filter(e=>e.type==='exam'&&!e.cancelled)
    .sort((a,b)=>(dateValue(a.date).getTime()+minutes(a.startTime)*60000)-(dateValue(b.date).getTime()+minutes(b.startTime)*60000)||a.title.localeCompare(b.title,'zh-TW'));
}
function actualTime(e,t) {
  const m=minutes(t);
  return `${addDays(e.date,Math.floor(m/1440))} ${clock(m%1440)}`;
}
export function examsView(state,s) {
  const exams=semesterExams(state,s);
  return `<section class="exam-overview"><div class="page-heading"><div><h1>全學期考試</h1><p class="muted">${esc(s.name)} · 共 ${exams.length} 場</p></div></div><p class="muted">依日期、時間排列，包含已結束的考試。點選查看資訊或修改。</p><div class="exam-list">${exams.length?exams.map(e=>`<button class="card exam-entry" data-action="edit-event" data-key="${esc(e.key)}" data-source-week="${e.weekNumber}"><span class="exam-entry-date">${esc(actualTime(e,e.startTime))}–${minutes(e.endTime)>=1440?esc(actualTime(e,e.endTime)):displayTime(e.endTime)}</span><strong>${esc(e.title)}</strong><span class="muted">第 ${e.weekNumber} 週${e.subject?` · ${esc(e.subject)}`:''}${e.room?` · ${esc(e.room)}`:''}${e.kind==='modify'?' · 本週已修改':''}${e.completed?' · 已完成':''}</span><span class="exam-entry-open">查看資訊 ›</span></button>`).join(''):'<div class="card"><h2>目前沒有考試事項</h2><p class="muted">在本週課表新增事項，將類型選為「考試」，即可顯示於此。</p></div>'}</div><p class="muted">僅列出類型為「考試」的課表事項；期中／期末週標記不會自動產生考試。</p></section>`;
}
