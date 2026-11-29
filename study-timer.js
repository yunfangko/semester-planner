import {uid} from './core.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const timerElapsed=(timer,now=Date.now())=>timer?timer.elapsedMs+(timer.runningSince===null?0:Math.max(0,now-timer.runningSince)):0;
export function formatStudyTime(ms){const seconds=Math.floor(ms/1000);return `${String(Math.floor(seconds/3600)).padStart(2,'0')}:${String(Math.floor(seconds/60)%60).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;}
export function changeStudyTimer(state,semesterId,subjectId,action,now=Date.now()){
 const independent=state.focusItems?.some(i=>i.id===subjectId);
 if((!independent&&!state.reviewSubjects?.some(s=>s.id===subjectId&&s.semesterId===semesterId))||!Number.isSafeInteger(now)||now<0)throw Error('計時項目或時間無效。');
 const next=structuredClone(state),timer=next.studyTimer;
 if(timer&&timer.subjectId!==subjectId)throw Error('請先切換到正在計時的科目，結束本次計時。');
 if(action==='start'){
  if(!timer)next.studyTimer={...(independent?{}:{semesterId}),subjectId,startedAt:now,runningSince:now,elapsedMs:0};
  else if(timer.runningSince===null)timer.runningSince=now;
 }else if(timer&&action==='pause'){timer.elapsedMs=timerElapsed(timer,now);timer.runningSince=null;}
 else if(timer&&action==='finish'){next.studySessions=(next.studySessions||[]).concat({id:uid(),...(independent?{}:{semesterId}),subjectId,startedAt:timer.startedAt,endedAt:now,durationMs:Math.max(1000,timerElapsed(timer,now)),note:''});delete next.studyTimer;}
 else throw Error('沒有可操作的計時。');return next;
}
export function setupStudyTimer({getState,getSemester,commit,showPanel,dialog,isSaving}){
 setInterval(()=>{const timer=getState().studyTimer;document.querySelectorAll('[data-study-clock]').forEach(el=>el.textContent=formatStudyTime(timer?.subjectId===el.dataset.studyClock?timerElapsed(timer):0));},1000);
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-study]');if(!b||isSaving())return;const state=getState(),s=getSemester(),subject=state.focusItems?.find(x=>x.id===b.dataset.subject)||state.reviewSubjects?.find(x=>x.id===b.dataset.subject&&x.semesterId===s?.id);if(!subject)return;
  const action=b.dataset.study;
  if(['start','pause','finish'].includes(action)){try{let next=state;if(action==='start'&&state.studyTimer&&state.studyTimer.subjectId!==subject.id){if(!confirm('儲存目前這段計時，並切換至「'+subject.name+'」？'))return;next=changeStudyTimer(state,state.studyTimer.semesterId,state.studyTimer.subjectId,'finish');}await commit(changeStudyTimer(next,s?.id,subject.id,action),action==='finish'?'專注時間已儲存':action==='pause'?'計時已暫停':'開始專注計時');}catch(error){showPanel('計時提示',`<p>${esc(error.message)}</p>`);}return;}
  const sessions=(state.studySessions||[]).filter(x=>x.subjectId===subject.id),record=sessions.find(x=>x.id===b.dataset.id);
  if(action==='history'){showPanel(`${subject.name} · 計時紀錄`,`<div class="study-history">${sessions.length?sessions.toReversed().map(x=>`<section class="review-bulk-unit"><strong>${esc(new Date(x.startedAt).toLocaleString('zh-TW',{hour12:false}))}</strong><p>${formatStudyTime(x.durationMs)}</p><p class="preserve-lines">${esc(x.note)}</p><button data-study="edit" data-subject="${subject.id}" data-id="${x.id}">修改紀錄</button></section>`).join(''):'<p class="muted">尚未儲存計時紀錄。</p>'}</div>`);return;}
  if(action==='delete'&&record){if(!confirm('刪除此筆讀書計時紀錄？'))return;const next=structuredClone(state);next.studySessions=next.studySessions.filter(x=>x.id!==record.id);if(await commit(next,'計時紀錄已刪除'))dialog.close();return;}
  if(action!=='edit'||!record)return;
  const seconds=Math.floor(record.durationMs/1000);
  showPanel('修改計時紀錄',`<form class="form" id="study-record-form"><div class="row"><label class="field">小時<input name="hours" type="number" min="0" max="87600" step="1" required value="${Math.floor(seconds/3600)}"></label><label class="field">分鐘<input name="minutes" type="number" min="0" max="59" step="1" required value="${Math.floor(seconds/60)%60}"></label><label class="field">秒<input name="seconds" type="number" min="0" max="59" step="1" required value="${seconds%60}"></label></div><label class="field">備註<textarea name="note" maxlength="3000">${esc(record.note||'')}</textarea></label><p class="error" role="alert"></p><div class="actions"><button type="button" class="danger" data-study="delete" data-subject="${subject.id}" data-id="${record.id}">刪除紀錄</button><button type="button" data-action="close">取消</button><button type="submit" class="primary">儲存</button></div></form>`);
  document.querySelector('#study-record-form').addEventListener('submit',async e=>{e.preventDefault();if(isSaving())return;const f=e.target,v=Object.fromEntries(new FormData(f)),durationMs=(Number(v.hours)*3600+Number(v.minutes)*60+Number(v.seconds))*1000;if(!Number.isSafeInteger(durationMs)||durationMs<=0){f.querySelector('.error').textContent='請輸入大於零的時間。';return;}const next=structuredClone(getState());next.studySessions=next.studySessions.map(x=>x.id===record.id?{...x,durationMs,note:v.note}:x);if(await commit(next,'計時紀錄已更新'))dialog.close();});
 });
}
