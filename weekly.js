import {uid,weekDates} from './core.js';
import {recurringView} from './recurring.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const quadrants=[['11','重要且急迫'],['10','重要、不急迫'],['01','不重要、急迫'],['00','不重要、不急迫']];
const quadrant=t=>`${t.important?1:0}${t.urgent?1:0}`;
export function weeklyView(state,s) {
 const w=state.selectedWeek,p=state.weeklyPlans?.find(p=>p.semesterId===s.id&&p.weekNumber===w),dates=weekDates(s,w);
 return `<section><div class="page-heading"><h1>週計畫</h1><button class="primary" data-week-plan="edit">${p?'修改週計畫':'建立週計畫'}</button></div><label class="field">週次<select id="plan-week">${Array.from({length:s.totalWeeks},(_,i)=>`<option value="${i+1}" ${w===i+1?'selected':''}>第 ${i+1} 週 · ${weekDates(s,i+1)[0]}</option>`).join('')}</select></label><p>${dates[0]}～${dates[6]}</p>${recurringView(state,s,dates[new Date().getDay()===0?6:new Date().getDay()-1],true)}<section class="card todo-group"><h2>本週目標</h2><p class="preserve-lines">${esc(p?.goal||'尚未填寫')}</p></section><div class="page-heading"><h2>任務 · ${p?.tasks.filter(t=>t.completed).length||0} / ${p?.tasks.length||0} 完成</h2><button class="primary" data-week-plan="add-task">＋ 新增任務</button></div><p class="muted">以重要與急迫分類；新任務預設為不重要、不急迫，可逐項調整。</p><div class="quadrants">${quadrants.map(([key,label])=>`<section class="card quadrant" data-quadrant="${key}"><h3>${label}</h3>${p?.tasks.filter(t=>quadrant(t)===key).map(t=>`<div class="quadrant-task ${t.completed?'done':''}"><div class="todo-item"><button class="todo-check" data-week-plan="toggle" data-id="${t.id}" role="checkbox" aria-checked="${t.completed}" aria-label="${esc(t.title)}">${t.completed?'✓':'○'}</button><button class="todo-detail" data-week-plan="view-task" data-id="${t.id}"><strong>${esc(t.title)}</strong>${t.note?'<small>查看詳細內容</small>':''}</button></div><details class="task-category"><summary aria-label="更改任務分類" title="更改任務分類">▾</summary><label class="field">任務分類<select data-task-quadrant="${t.id}" aria-label="${esc(t.title)}的分類">${quadrants.map(([k,l])=>`<option value="${k}" ${k===key?'selected':''}>${l}</option>`).join('')}</select></label></details></div>`).join('')||'<p class="muted">尚無任務</p>'}</section>`).join('')}</div>${p?'<button class="danger" data-week-plan="delete">刪除本週計畫</button>':''}</section>`;
}
export function setupWeekly({getState,getSemester,commit,render,showPanel,dialog,isSaving}) {
 document.addEventListener('change',async e=>{
  if(e.target.id==='plan-week'){getState().selectedWeek=Number(e.target.value);render();return;}
  const id=e.target.dataset.taskQuadrant;if(!id)return;
  if(isSaving()){render();return;}
  const key=e.target.value,next=structuredClone(getState()),p=next.weeklyPlans?.find(p=>p.semesterId===getSemester().id&&p.weekNumber===next.selectedWeek),t=p?.tasks.find(t=>t.id===id);
  if(t&&quadrants.some(([k])=>k===key)){t.important=key[0]==='1';t.urgent=key[1]==='1';await commit(next,'任務分類已儲存');}
 });
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-week-plan]');if(!b||isSaving())return;
  const state=getState(),s=getSemester(),w=state.selectedWeek,p=state.weeklyPlans?.find(p=>p.semesterId===s.id&&p.weekNumber===w);
  const replace=async plan=>{const next=structuredClone(getState());next.weeklyPlans=(next.weeklyPlans||[]).filter(x=>x.semesterId!==s.id||x.weekNumber!==w);if(plan)next.weeklyPlans.push(plan);return commit(next,'週計畫已儲存');};
  if(b.dataset.weekPlan==='toggle'&&p){await replace({...p,tasks:p.tasks.map(t=>t.id===b.dataset.id?{...t,completed:!t.completed}:t)});return;}
  if(b.dataset.weekPlan==='delete'){if(confirm('確定刪除此週計畫？課表及每日待辦不受影響。'))await replace(null);return;}
  const task=p?.tasks.find(t=>t.id===b.dataset.id);
  if(b.dataset.weekPlan==='view-task'&&task){
   showPanel('任務資訊 · 第 '+w+' 週',`<article class="event-info"><h2>${esc(task.title)}</h2><p>${esc(quadrants.find(([k])=>k===quadrant(task))[1])} · ${task.completed?'已完成':'未完成'}</p><p class="preserve-lines">${esc(task.note||'尚未填寫詳細內容')}</p><div class="actions"><button data-week-plan="edit-task" data-id="${task.id}" class="primary">修改任務</button><button data-week-plan="delete-task" data-id="${task.id}" class="danger">刪除任務</button></div></article>`);return;
  }
  if(b.dataset.weekPlan==='delete-task'&&task){if(confirm('確定刪除此任務？')&&await replace({...p,tasks:p.tasks.filter(t=>t.id!==task.id)}))dialog.close();return;}
  if(b.dataset.weekPlan==='add-task'||(b.dataset.weekPlan==='edit-task'&&task)){
   showPanel((task?'修改任務':'新增任務')+' · 第 '+w+' 週',`<form id="weekly-task-form" class="form"><label class="field">任務內容<input name="title" required maxlength="120" value="${esc(task?.title)}" placeholder="輸入這週要完成的任務"></label><label class="field">詳細內容<textarea name="note" rows="5" maxlength="3000">${esc(task?.note)}</textarea></label><label class="field">重要／急迫<select name="quadrant">${quadrants.map(([key,label])=>`<option value="${key}" ${key===(task?quadrant(task):'00')?'selected':''}>${label}</option>`).join('')}</select></label><p class="error" role="alert"></p><div class="actions"><button type="button" data-action="close">取消</button><button class="primary" type="submit">儲存任務</button></div></form>`);
   const form=document.querySelector('#weekly-task-form');
   form.elements.title.focus();
   form.addEventListener('submit',async e=>{
    e.preventDefault();if(isSaving())return;
    const title=form.elements.title.value.trim(),key=form.elements.quadrant.value;
    const current=getState().weeklyPlans?.find(x=>x.semesterId===s.id&&x.weekNumber===w);
    if(!title || (!task&&(current?.tasks.length||0)>=100)){form.querySelector('.error').textContent=!title?'請填寫任務內容。':'每週最多 100 項任務。';return;}
    const updated={...task,id:task?.id||uid(),title,note:form.elements.note.value,completed:task?.completed||false,important:key[0]==='1',urgent:key[1]==='1'};
    if(await replace({...current,semesterId:s.id,weekNumber:w,goal:current?.goal||'',tasks:task?current.tasks.map(t=>t.id===task.id?updated:t):[...(current?.tasks||[]),updated]}))dialog.close();
    else form.querySelector('.error').textContent='儲存失敗，請重試。';
   });return;
  }
  showPanel('第 '+w+' 週計畫',`<form id="weekly-form" class="form"><label class="field">本週目標<textarea name="goal" maxlength="3000">${esc(p?.goal)}</textarea></label><label class="field" ${p?'hidden':''}>任務清單（每行一項，最多 100 項）<textarea name="tasks" rows="8">${esc(p?.tasks.map(t=>t.title).join('\n'))}</textarea></label><p class="error" role="alert"></p><div class="actions"><button type="button" data-action="close">取消</button><button class="primary" type="submit">儲存週計畫</button></div></form>`);
  document.querySelector('#weekly-form').addEventListener('submit',async e=>{e.preventDefault();if(isSaving())return;const f=e.target,lines=f.elements.tasks.value.split('\n').map(t=>t.trim()).filter(Boolean);if(lines.length>100||lines.some(t=>t.length>120)){f.querySelector('.error').textContent='最多 100 項，每項最多 120 字。';return;}const remaining=[...(p?.tasks||[])];const tasks=p?p.tasks:lines.map(title=>{const i=remaining.findIndex(t=>t.title===title);return i<0?{id:uid(),title,completed:false,important:false,urgent:false}:remaining.splice(i,1)[0];});if(await replace({semesterId:s.id,weekNumber:w,goal:f.elements.goal.value,tasks}))dialog.close();});
 });
}
