import {uid,TYPES,weekDates,withinPeriod,localToday,minutes,clock,validateTime} from './core.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const days=['一','二','三','四','五','六','日'];
export const recurringTodo=(state,s,w,id)=>(state.todos||[]).find(t=>t.semesterId===s.id&&t.recurringTaskId===id&&t.recurringWeek===w);
export function changeRecurringTodo(state,s,w,id,widget) {
 if(!Number.isInteger(w)||w<1||w>s.totalWeeks)throw Error('請選擇有效週次。');
 const occurrence=recurringWeek(state,s,w).find(t=>t.id===id);
 if(!occurrence)throw Error('本週沒有此固定事項，請重新選擇週次。');
 const next=structuredClone(state),existing=recurringTodo(next,s,w,id);
 if(existing){if(widget!==undefined)existing.showInWidget=widget;return next;}
 next.todos=next.todos||[];
 next.todos.push({id:uid(),semesterId:s.id,title:occurrence.title,note:occurrence.note,date:occurrence.date,dueTime:occurrence.dueTime,completed:occurrence.completed,showInWidget:!!widget,recurringTaskId:id,recurringWeek:w});
 return next;
}
function todoButtons(state,s,w,t) {
 const todo=recurringTodo(state,s,w,t.id);
 return `<button data-recurring="todo" data-id="${t.id}" ${todo?'disabled':''}>${todo?'✓ 已加入待辦':'＋ 加入待辦'}</button><button data-recurring="widget" data-id="${t.id}" aria-pressed="${!!todo?.showInWidget}">${todo?.showInWidget?'移出小工具':'＋ 加入小工具'}</button>`;
}
export function checkRecurringSchedule(state,s,id,w,date,startTime,endTime,existingId){
 const task=state.recurringTasks?.find(t=>t.id===id&&t.semesterId===s.id);
 if(!task||!Number.isInteger(w)||w<1||w>s.totalWeeks)throw Error('這項固定事項已移除，請重新整理。');
 validateTime(startTime,endTime);
 const deadline=weekDates(s,w)[task.dueWeekday-1];
 if(!withinPeriod(s,date)||!withinPeriod(s,deadline)||Date.parse(date)+minutes(endTime)*60000>Date.parse(deadline)+minutes(task.dueTime)*60000)throw Error('安排的結束時間必須在本週截止時間之前。');
}
export function recurringWeek(state,s,w){
 return (state.recurringTasks||[]).filter(t=>t.semesterId===s.id).map(t=>{
  const date=weekDates(s,w)[t.dueWeekday-1],events=state.events.filter(e=>e.recurringTaskId===t.id&&e.recurringWeek===w&&e.semesterId===s.id);
  const intervals=events.map(e=>[Date.parse(e.date)/60000+minutes(e.startTime),Date.parse(e.date)/60000+minutes(e.endTime)]).sort((a,b)=>a[0]-b[0]);
  let planned=0,end=-Infinity;for(const [a,b] of intervals){planned+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);}
  const remaining=Math.max(0,t.duration-planned),progress=state.recurringProgress?.find(p=>p.taskId===t.id&&p.weekNumber===w&&p.semesterId===s.id);
  const completed=progress?.completed??(events.length>0&&remaining===0&&events.every(e=>e.completed));
  return {...t,date,event:events[0],events,planned,remaining,completed};
 }).filter(t=>withinPeriod(s,t.date)).sort((a,b)=>(a.date+a.dueTime).localeCompare(b.date+b.dueTime));
}
export function recurringView(state,s,date,manage=false){
 const rows=recurringWeek(state,s,state.selectedWeek),pending=rows.filter(t=>t.remaining>0&&!t.completed),daily=pending.filter(t=>t.date===date),today=localToday(),tomorrow=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
 const row=t=>`<div class="recurring-item"><div><strong>${esc(t.title)}</strong><small>${t.date} ${t.dueTime} 前 · 預計 ${t.duration} 分鐘</small><small>已安排 ${t.planned} 分鐘 · 尚需安排 ${t.remaining} 分鐘</small>${t.date===today?'<span class="pill orange">今日須完成，尚未排入</span>':t.date===tomorrow?'<span class="pill orange">明日到期，請安排</span>':t.date<today?'<span class="pill orange">已到期，尚未排入</span>':''}</div><div class="recurring-actions"><button data-recurring="edit" data-id="${t.id}" aria-label="修改固定事項：${esc(t.title)}">修改</button><button data-recurring="schedule" data-id="${t.id}">${t.planned?'繼續安排':'排入課表'}</button>${todoButtons(state,s,state.selectedWeek,t)}</div></div>`;
 return `<details class="card recurring-panel" ${manage?'open':''}><summary>待排事項 · 本週 ${pending.length} 項${pending.some(t=>t.date===today)?' · 今日尚未排入':''}${pending.some(t=>t.date===tomorrow)?' · 明日待安排':''}</summary><div class="recurring-content"><div class="page-heading"><h2>每週固定清單</h2><button data-recurring="new" class="primary">＋ 新增固定事項</button></div><p class="muted">設定截止時間後，每週各自安排與完成。加入小工具會一併建立本週待辦，各週可自行選擇加入。</p><h3>當日待排 · ${date}</h3>${daily.map(row).join('')||'<p class="muted">此日沒有到期的未排事項。</p>'}<h3>當週待排</h3>${pending.map(row).join('')||'<p class="muted">本週沒有未排事項。</p>'}<details><summary>管理固定清單／本週完成狀態</summary>${(state.recurringTasks||[]).filter(t=>t.semesterId===s.id).map(t=>{const occurrence=rows.find(r=>r.id===t.id);return `<div class="recurring-item"><div><strong>${esc(t.title)}</strong><small>每週${days[t.dueWeekday-1]} ${t.dueTime} 前 · ${occurrence?occurrence.completed?'本週已完成':occurrence.remaining===0?'本週已排足時間':occurrence.planned?'本週部分已安排':'本週未排入':'本週截止日在期間外'}</small>${occurrence?`<small>預計 ${t.duration} 分鐘 · 已安排 ${occurrence.planned} 分鐘 · 尚需安排 ${occurrence.remaining} 分鐘</small>`:''}</div><div class="actions">${occurrence?`<button data-recurring="toggle" data-id="${t.id}">${occurrence.completed?'恢復未完成':'完成本週'}</button>`:''}${occurrence?todoButtons(state,s,state.selectedWeek,t):''}<button data-recurring="edit" data-id="${t.id}">修改</button><button data-recurring="delete" data-id="${t.id}" class="danger">刪除</button></div></div>`;}).join('')||'<p class="muted">尚未建立固定事項。</p>'}</details></div></details>`;
}
export function setupRecurring({getState,getSemester,getDate,commit,showPanel,dialog,isSaving,schedule}){
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-recurring]');if(!b||isSaving())return;
  const state=getState(),s=getSemester(),w=state.selectedWeek,t=state.recurringTasks?.find(t=>t.id===b.dataset.id&&t.semesterId===s.id),action=b.dataset.recurring;
  if((action==='todo'||action==='widget')&&t){const widget=action==='widget'?!recurringTodo(state,s,w,t.id)?.showInWidget:undefined;await commit(changeRecurringTodo(state,s,w,t.id,widget),action==='todo'?'已加入本週待辦':widget?'已加入待辦與小工具':'已移出小工具，待辦仍保留');return;}
  if(action==='schedule'&&t){const occurrence=recurringWeek(state,s,w).find(x=>x.id===t.id);if(!occurrence||occurrence.remaining===0||occurrence.completed)return;schedule(occurrence,occurrence.date,w);return;}
  if(action==='toggle'&&t){const next=structuredClone(state),occurrence=recurringWeek(state,s,w).find(x=>x.id===t.id);if(!occurrence)return;for(const event of next.events)if(event.recurringTaskId===t.id&&event.recurringWeek===w)event.completed=!occurrence.completed;next.recurringProgress=(next.recurringProgress||[]).filter(p=>p.taskId!==t.id||p.weekNumber!==w);next.recurringProgress.push({semesterId:s.id,taskId:t.id,weekNumber:w,completed:!occurrence.completed});await commit(next,'本週完成狀態已更新');return;}
  if(action==='delete'&&t){if(!confirm('刪除此每週固定事項？已排入課表的安排及已新增待辦會保留，固定清單與完成紀錄將移除。'))return;const next=structuredClone(state);next.recurringTasks=next.recurringTasks.filter(x=>x.id!==t.id);next.recurringProgress=next.recurringProgress?.filter(p=>p.taskId!==t.id)||[];for(const event of next.events)if(event.recurringTaskId===t.id){delete event.recurringTaskId;delete event.recurringWeek;}for(const todo of next.todos||[])if(todo.recurringTaskId===t.id){delete todo.recurringTaskId;delete todo.recurringWeek;}await commit(next,'固定事項已刪除');return;}
  if(action!=='new'&&action!=='edit')return;
  showPanel(t?'修改每週固定事項':'新增每週固定事項',`<form id="recurring-form" class="form"><label class="field">事項名稱<input name="title" required maxlength="120" value="${esc(t?.title)}"></label><label class="field">類型<select name="type">${Object.entries(TYPES).map(([k,v])=>`<option value="${k}" ${k===(t?.type||'assignment')?'selected':''}>${v}</option>`).join('')}</select></label><div class="row"><label class="field">每週截止日<select name="dueWeekday">${days.map((d,i)=>`<option value="${i+1}" ${i+1===(t?.dueWeekday||5)?'selected':''}>星期${d}</option>`).join('')}</select></label><label class="field">截止時間<select name="dueTime">${Array.from({length:48},(_,i)=>clock(i*30)).map(v=>`<option ${v===(t?.dueTime||'18:00')?'selected':''}>${v}</option>`).join('')}</select></label></div><label class="field">預計完成所需時間（分鐘）<input type="number" name="duration" min="1" max="10080" step="1" required value="${t?.duration||60}"></label><small class="muted">可輸入 1 分鐘以上的整數；課表每格為 30 分鐘，可分多次安排。已安排時間不代表已完成。</small><label class="field">詳細內容<textarea name="note" maxlength="3000" rows="4">${esc(t?.note)}</textarea></label><p class="muted">${t?'修改會更新各週的固定清單；已排入的課表與已加入的待辦保留原內容。':'每週重複，時間由你手動選擇。'}</p><p class="error" role="alert"></p><div class="actions"><button type="button" data-action="close">取消</button><button type="submit" class="primary">儲存</button></div></form>`);
  document.querySelector('#recurring-form').addEventListener('submit',async e=>{e.preventDefault();if(isSaving())return;const f=e.target,v=Object.fromEntries(new FormData(f)),next=structuredClone(getState()),updated={id:t?.id||uid(),semesterId:s.id,title:v.title.trim(),note:v.note,type:v.type,dueWeekday:Number(v.dueWeekday),dueTime:v.dueTime,duration:Number(v.duration)};next.recurringTasks=next.recurringTasks||[];if(t)next.recurringTasks=next.recurringTasks.map(x=>x.id===t.id?updated:x);else next.recurringTasks.push(updated);try{if(await commit(next,'每週固定事項已儲存'))dialog.close();else f.querySelector('.error').textContent='儲存失敗，請重試。';}catch(error){f.querySelector('.error').textContent=error.message;}});
 });
}
