import {holidayFor} from './holidays.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function calendarHoliday(state,date){return [...new Set([holidayFor(date),state.customHolidays?.find(h=>h.date===date)?.name].filter(Boolean))].join(' · ');}
export function setupCustomHolidays({getState,getDate,commit,showPanel,dialog,isSaving}){
 document.addEventListener('click',e=>{
  if(!e.target.closest('[data-custom-holiday]')||isSaving())return;
  const date=getDate(),old=getState().customHolidays?.find(h=>h.date===date);
  showPanel('當日放假',`<form id="custom-holiday-form" class="form"><label class="field">放假日期<input name="date" type="date" required value="${date}" min="2000-01-01" max="2099-12-31"></label><label class="field">放假名稱<input name="name" required maxlength="80" value="${esc(old?.name||'臨時放假')}" placeholder="例如：校慶補假"></label><p class="muted">將日期標示為紅色；原有課程與行程保留。適用此帳號的同一日期。</p><p class="error" role="alert"></p><div class="actions"><button type="button" id="remove-custom-holiday" ${old?'':'hidden'}>取消放假標示</button><button type="button" data-action="close">關閉</button><button class="primary" type="submit">儲存放假標示</button></div></form>`);
  const f=document.querySelector('#custom-holiday-form');
  f.elements.date.addEventListener('change',()=>{const holiday=getState().customHolidays?.find(h=>h.date===f.elements.date.value);f.elements.name.value=holiday?.name||'臨時放假';f.querySelector('#remove-custom-holiday').hidden=!holiday;});
  f.addEventListener('submit',async e=>{e.preventDefault();if(isSaving())return;const date=f.elements.date.value,name=f.elements.name.value.trim(),next=structuredClone(getState());if(!name){f.querySelector('.error').textContent='請填寫放假名稱。';return;}next.customHolidays=(next.customHolidays||[]).filter(h=>h.date!==date).concat({date,name});if(await commit(next,'當日放假標示已儲存'))dialog.close();else f.querySelector('.error').textContent='儲存失敗，請重試。';});
  f.querySelector('#remove-custom-holiday').addEventListener('click',async()=>{if(isSaving()||!confirm('取消此日期的自訂放假標示？週末與國定假日仍會保持紅色。'))return;const next=structuredClone(getState());next.customHolidays=(next.customHolidays||[]).filter(h=>h.date!==f.elements.date.value);if(await commit(next,'自訂放假標示已取消'))dialog.close();else f.querySelector('.error').textContent='取消失敗，請重試。';});
 });
}
