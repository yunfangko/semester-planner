import {weeklyUnplannedTime,weekDates,unplannedTime,clock,displayTime,validateState} from './core.js';
const duration=m=>`${Math.floor(m/60)} 小時${m%60?' '+m%60+' 分鐘':''}`;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options=(value,last)=>Array.from({length:last+1},(_,i)=>clock(i*30)).map(t=>`<option value="${t}" ${t===value?'selected':''}>${displayTime(t)}</option>`).join('');
const exclusionRow=(x={title:'',startTime:'12:00',endTime:'13:00'})=>`<fieldset class="exclusion-row"><legend>排除時段</legend><label class="field">名稱<input name="exclusionTitle" maxlength="80" required value="${esc(x.title)}" placeholder="例如：吃飯、午覺"></label><div class="row"><label class="field">開始<select name="exclusionStart">${options(x.startTime,95)}</select></label><label class="field">結束<select name="exclusionEnd">${options(x.endTime,96)}</select></label></div><button type="button" data-remove-exclusion>移除此時段</button></fieldset>`;
const settingsForm=(saved,date,start,end)=>`<form id="day-window-form" data-date="${date}" class="form"><div class="row"><label class="field">當日開始<select name="startTime">${options(start,47)}</select></label><label class="field">當日結束<select name="endTime">${options(end,96)}</select></label></div><section><h3>自訂排除時段</h3><p>只扣除此日期的可用時間，不新增課表事項；超出計算範圍的部分不扣除。</p><div id="exclusion-list">${(saved?.exclusions||[]).map(exclusionRow).join('')}</div><button type="button" id="add-exclusion">＋ 新增排除時段</button></section><p class="error" role="alert"></p><div class="actions"><button type="submit" class="primary">儲存當日時間</button>${saved?'<button type="button" id="reset-day-window">恢復預設</button>':''}</div></form>`;
export function freeTimeView(state,s,date){
 const saved=state.dayWindows?.find(d=>d.date===date),start=saved?.startTime||s.dayStartTime,end=saved?.endTime||s.dayEndTime;
 const result=unplannedTime(state,date,start,end),weekly=weeklyUnplannedTime(state,s,state.selectedWeek),dates=weekDates(s,state.selectedWeek);
 return `<details class="card free-time"><summary><span>${Number(date.slice(5,7))}/${Number(date.slice(8,10))} 未安排 <strong>${duration(result.free)}</strong><small class="weekly-free-time">本週未安排 <strong>${duration(weekly.free)}</strong></small></span><span>設定 ▾</span></summary><p>計算 ${displayTime(start)}–${displayTime(end)}，已安排 ${duration(result.planned)}，另外排除 ${duration(result.excluded)}。包含所有學期行程，重疊只計一次；計算整段時間，不扣除已過時間。</p><p class="muted">本週 ${dates[0]}～${dates[6]} · ${weekly.days} 天；可用 ${duration(weekly.total)}，已安排 ${duration(weekly.planned)}，另外排除 ${duration(weekly.excluded)}。依每日自訂時間或學期預設計算，跨午夜及重疊只計一次，假期只計期間內日期；不扣除已過時間。</p><div data-time-settings data-date="${date}" data-start="${start}" data-end="${end}"></div></details>`;
}
export function setupFreeTime({getState,commit}){
 document.addEventListener('toggle',e=>{
  const panel=e.target;if(!panel.matches?.('.free-time')||!panel.open)return;
  const body=panel.querySelector('[data-time-settings]');if(!body||body.querySelector('form'))return;
  const {date,start,end}=body.dataset,saved=getState().dayWindows?.find(d=>d.date===date);
  body.innerHTML=settingsForm(saved,date,start,end);
 },true);
 document.addEventListener('submit',async e=>{
  if(e.target.id!=='day-window-form')return;e.preventDefault();const f=e.target,next=structuredClone(getState());
  const item={date:f.dataset.date,startTime:f.elements.startTime.value,endTime:f.elements.endTime.value};
  const exclusions=[...f.querySelectorAll('.exclusion-row')].map(row=>({title:row.querySelector('[name="exclusionTitle"]').value.trim(),startTime:row.querySelector('[name="exclusionStart"]').value,endTime:row.querySelector('[name="exclusionEnd"]').value}));
  if(exclusions.length)item.exclusions=exclusions;
  try{next.dayWindows=(next.dayWindows||[]).filter(d=>d.date!==item.date).concat(item);validateState(next);if(!await commit(next,'當日時間已儲存'))f.querySelector('.error').textContent='未能儲存，請重試。';}catch(error){f.querySelector('.error').textContent=error.message;}
 });
 document.addEventListener('click',async e=>{
  if(e.target.id==='add-exclusion'){const list=document.querySelector('#exclusion-list');if(list.children.length>=30){e.target.closest('form').querySelector('.error').textContent='最多 30 項排除時段。';return;}list.insertAdjacentHTML('beforeend',exclusionRow());list.lastElementChild.querySelector('input').focus();return;}
  if(e.target.hasAttribute('data-remove-exclusion')){e.target.closest('.exclusion-row').remove();return;}
  if(e.target.id!=='reset-day-window')return;if(!confirm('恢復預設時間並清除當日排除時段？'))return;const date=e.target.closest('form').dataset.date,next=structuredClone(getState());next.dayWindows=(next.dayWindows||[]).filter(d=>d.date!==date);await commit(next,'已恢復預設時間');});
}
