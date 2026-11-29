import {moveReviewItem,insertReviewItems,applyReviewColumns} from './review-structure.js';
import {uid,localToday,validDate} from './core.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaultStages=['初讀','複習 1','複習 2','複習 3'];
let chosenSubject='';
let tableScroll=0;
export function restoreReviewScroll(){const table=document.querySelector('.review-scroll');if(table)table.scrollLeft=tableScroll;}
function groupSelect(subject,value='',name='groupId'){
 return `<label class="field">章節群組<select name="${name}"><option value="">未分組</option>${(subject.groups||[]).map(g=>`<option value="${g.id}" ${g.id===value?'selected':''}>${esc(g.name)}</option>`).join('')}</select></label>`;
}
function stageRow(label,origin,index){return `<div class="review-stage-row" data-stage-origin="${origin??''}"><label class="field">進度欄位<input name="stage${index}" required maxlength="20" value="${esc(label)}"></label><button type="button" data-stage-remove aria-label="刪除此進度欄位">刪除欄位</button></div>`;}
function wireStages(form,subject){
 const list=form.querySelector('#review-stage-list');if(!list)return;
 const number=()=>list.querySelectorAll('input').forEach((input,i)=>input.name='stage'+i);
 form.querySelector('#review-add-stage').addEventListener('click',()=>{if(list.children.length>=12){form.querySelector('.error').textContent='最多 12 個進度欄位。';return;}list.insertAdjacentHTML('beforeend',stageRow('新進度',null,list.children.length));number();});
 list.addEventListener('click',e=>{const b=e.target.closest('[data-stage-remove]');if(!b)return;if(list.children.length<=1){form.querySelector('.error').textContent='至少保留一個進度欄位。';return;}const row=b.closest('[data-stage-origin]'),origin=row.dataset.stageOrigin;
  if(origin!==''&&subject?.units.some(u=>u.dates[Number(origin)])&&!confirm('此欄已有完成日期。儲存後將刪除此欄及對應紀錄，確定移除？'))return;
  row.remove();number();
 });
}
function reviewRows(subject){
 const buckets=[...(subject.groups||[]).map(g=>({...g,units:subject.units.filter(u=>u.groupId===g.id)})),{id:'',name:'未分組',units:subject.units.filter(u=>!u.groupId)}];let n=0;
 return buckets.map((g,gi)=>{
  const header=(g.id||(subject.groups||[]).length&&g.units.length)?`<tr class="review-group-row"><th colspan="${subject.stages.length+1}"><div class="review-group-heading"><strong>${esc(g.name)}</strong><span>${g.units.length} 項</span>${g.id?`<button data-review="move-group" data-group="${g.id}" data-direction="-1" aria-label="上移群組" ${gi===0?'disabled':''}>↑</button><button data-review="move-group" data-group="${g.id}" data-direction="1" aria-label="下移群組" ${gi===(subject.groups.length-1)?'disabled':''}>↓</button><button data-review="edit-group" data-group="${g.id}">改名</button><button data-review="delete-group" data-group="${g.id}">移除群組</button>`:''}<button data-review="add-units" data-group="${g.id}">＋ 新增內容</button></div></th></tr>`:'';
  return header+g.units.map((u,index)=>`<tr><th scope="row"><button class="review-unit" data-review="view-unit" data-id="${u.id}"><span>${String(++n).padStart(2,'0')}</span><strong>${esc(u.title)}</strong></button><div class="review-row-actions"><button data-review="move-unit" data-id="${u.id}" data-direction="-1" aria-label="上移${esc(u.title)}" ${index===0?'disabled':''}>↑</button><button data-review="move-unit" data-id="${u.id}" data-direction="1" aria-label="下移${esc(u.title)}" ${index===g.units.length-1?'disabled':''}>↓</button><button data-review="insert-unit" data-id="${u.id}">下方插入</button></div></th>${u.dates.map((date,i)=>`<td><button type="button" class="review-check ${date?'checked':''}" data-review="toggle" data-id="${u.id}" data-stage="${i}" role="checkbox" aria-checked="${!!date}" aria-label="${esc(u.title+' · '+subject.stages[i]+(date?' · 已完成 '+date:' · 未完成'))}"><span aria-hidden="true">${date?'✓':'○'}</span><small>${date?date.slice(5).replace('-','/'):'未完成'}</small></button></td>`).join('')}</tr>`).join('');
 }).join('');
}
export function reviewSummary(subject) {
 const units=subject?.units||[],stages=subject?.stages||defaultStages;
 const checked=units.reduce((n,u)=>n+u.dates.filter(Boolean).length,0),total=units.length*stages.length;
 return {checked,total,percent:total?Math.floor(checked/total*100):0,completed:units.filter(u=>u.dates.every(Boolean)).length,stageCounts:stages.map((_,i)=>units.filter(u=>u.dates[i]).length)};
}
export function toggleReview(state,semesterId,subjectId,unitId,stage,date=localToday()) {
 if(!validDate(date))throw Error('完成日期無效。');
 const next=structuredClone(state),subject=next.reviewSubjects?.find(s=>s.id===subjectId&&s.semesterId===semesterId),unit=subject?.units.find(u=>u.id===unitId);
 if(!unit||!Number.isInteger(stage)||stage<0||stage>=subject.stages.length)throw Error('找不到複習項目，請重新整理。');
 unit.dates[stage]=unit.dates[stage]?null:date;return next;
}
export function reviewView(state,s) {
 const subjects=(state.reviewSubjects||[]).filter(x=>x.semesterId===s.id);
 const current=subjects.find(x=>x.id===chosenSubject)||subjects[0];chosenSubject=current?.id||'';
 const previous=typeof document==='undefined'?null:document.querySelector('.review-scroll');
 tableScroll=previous?.dataset.subject===chosenSubject?previous.scrollLeft:0;
 const summary=reviewSummary(current);
 return `<section class="review-page"><div class="page-heading"><div><div class="eyebrow">${esc(s.name)}</div><h1>複習進度</h1></div><button class="primary" data-review="new-subject">＋ 新增科目</button></div>${!current?'<div class="card review-empty"><h2>建立你的單科進度表</h2><p class="muted">依章節或主題新增內容，逐格記錄初讀與多次複習進度。</p><button data-review="new-subject">新增第一個科目</button></div>':`<div class="review-controls"><label class="field">科目<select id="review-subject">${subjects.map(x=>`<option value="${x.id}" ${x.id===current.id?'selected':''}>${esc(x.name)} · ${reviewSummary(x).percent}%</option>`).join('')}</select></label><button data-review="edit-subject">批次修改</button><button data-review="delete-subject" class="danger">刪除科目</button></div><div class="card review-summary"><div><span class="muted">整體進度</span><strong>${summary.percent}<small>%</small></strong></div><div class="review-summary-detail"><progress max="${summary.total||1}" value="${summary.checked}" aria-label="${esc(current.name)}整體複習進度"></progress><span>${summary.checked} / ${summary.total} 格完成 · ${summary.completed} / ${current.units.length} 項全數完成</span></div></div><div class="page-heading review-table-heading"><h2>${esc(current.name)}</h2><div class="review-heading-actions"><button data-review="new-group">＋ 新增章節群組</button><button data-review="add-units">＋ 新增章節／主題</button></div></div><p class="muted review-hint">勾選格子記錄完成日期，再按一次可取消。點章節查看詳細內容；手機可左右滑動表格。</p><div class="card review-table-card"><div class="review-scroll" data-subject="${current.id}" role="region" aria-label="${esc(current.name)}複習進度表，可左右捲動" tabindex="0"><table class="review-table" style="min-width:${180+current.stages.length*95}px"><colgroup><col style="width:180px">${current.stages.map(()=>'<col>').join('')}</colgroup><caption class="visually-hidden">${esc(current.name)}章節與複習紀錄</caption><thead><tr><th scope="col">章節／主題</th>${current.stages.map((label,i)=>`<th scope="col">${esc(label)}<small>${summary.stageCounts[i]} / ${current.units.length}</small></th>`).join('')}</tr></thead><tbody>${reviewRows(current)}</tbody></table></div>${!current.units.length?'<div class="review-empty"><p class="muted">還沒有章節，新增後就能逐格記錄進度。</p></div>':''}</div>`}</section>`;
}
export function setupReview({getState,getSemester,commit,render,showPanel,dialog,isSaving,addTodo,schedule}) {
 document.addEventListener('change',e=>{if(e.target.id==='review-subject'){chosenSubject=e.target.value;render();}});
 document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-review]');if(!b||isSaving())return;
  const state=getState(),s=getSemester(),subject=state.reviewSubjects?.find(x=>x.id===chosenSubject&&x.semesterId===s.id),unit=subject?.units.find(u=>u.id===b.dataset.id),action=b.dataset.review;
  const replace=async updated=>{const next=structuredClone(getState());next.reviewSubjects=(next.reviewSubjects||[]).filter(x=>x.id!==updated.id).concat(updated);return commit(next,'複習進度已儲存');};
  if((action==='move-unit'||action==='move-group')&&subject){const focused=document.activeElement===b;await replace(moveReviewItem(subject,action==='move-group'?b.dataset.group:b.dataset.id,Number(b.dataset.direction),action==='move-group'));if(focused)document.querySelector('[data-review="'+action+'"]['+(action==='move-group'?'data-group':'data-id')+'="'+(b.dataset.group||b.dataset.id)+'"][data-direction="'+b.dataset.direction+'"]')?.focus({preventScroll:true});return;}
  if(action==='delete-group'&&subject){if(!confirm('移除此章節群組？內容與完成紀錄會保留，移至未分組。'))return;await replace({...subject,groups:subject.groups.filter(g=>g.id!==b.dataset.group),units:subject.units.map(u=>{const v={...u};if(v.groupId===b.dataset.group)delete v.groupId;return v;})});return;}
  if(action==='todo'&&unit){addTodo({title:unit.title,note:unit.note,undated:true});return;}
  if(action==='schedule'&&unit){schedule(subject,unit);return;}
  if(action==='toggle'&&subject&&unit){const focused=document.activeElement===b;await commit(toggleReview(state,s.id,subject.id,unit.id,Number(b.dataset.stage)),'');if(focused)document.querySelector(`.review-check[data-id="${unit.id}"][data-stage="${b.dataset.stage}"]`)?.focus({preventScroll:true});return;}
  if(action==='delete-subject'&&subject){if(!confirm(`刪除「${subject.name}」及 ${subject.units.length} 項複習紀錄？此操作無法復原。`))return;const next=structuredClone(state);next.reviewSubjects=next.reviewSubjects.filter(x=>x.id!==subject.id);await commit(next,'科目已刪除');return;}
  if(action==='delete-unit'&&unit){if(!confirm(`刪除「${unit.title}」及其複習紀錄？`))return;if(await replace({...subject,units:subject.units.filter(u=>u.id!==unit.id)}))dialog.close();return;}
  if(action==='view-unit'&&unit){showPanel('複習內容',`<article class="event-info"><span class="pill">${esc(subject.name)}</span><h2>${esc(unit.title)}</h2><p class="preserve-lines">${esc(unit.note||'尚未填寫詳細內容')}</p><dl>${subject.stages.map((label,i)=>`<dt>${esc(label)}</dt><dd>${unit.dates[i]?esc(unit.dates[i])+' · 已完成':'未完成'}</dd>`).join('')}</dl><div class="actions"><button class="primary" data-review="edit-unit" data-id="${unit.id}">修改內容／日期</button><button data-review="todo" data-id="${unit.id}">＋ 加入待辦</button><button data-review="schedule" data-id="${unit.id}">排入行程</button><button class="danger" data-review="delete-unit" data-id="${unit.id}">刪除章節</button></div></article>`);return;}
  let body='',id='';
  if(action==='new-subject'||(action==='edit-subject'&&subject)){
   const editing=action==='edit-subject';id='review-subject-form';body=`<label class="field">科目名稱<input name="name" required maxlength="80" value="${esc(editing?subject.name:'')}" placeholder="例如：財務管理"></label><fieldset class="review-stage-fields"><legend>進度欄位（1–12 欄，預設四欄）</legend><div id="review-stage-list">${(editing?subject.stages:defaultStages).map((label,i)=>stageRow(label,i,i)).join('')}</div><button type="button" id="review-add-stage">＋ 新增進度欄位</button></fieldset><p class="muted">改名會保留各欄現有的勾選紀錄。${editing?'在下方一次修改所有章節，按儲存後才會套用。':''}</p>${editing?subject.units.map((u,i)=>`<fieldset class="review-bulk-unit"><legend>章節 ${i+1}</legend><label class="field">章節／主題<input name="unitTitle${i}" required maxlength="120" value="${esc(u.title)}"></label>${groupSelect(subject,u.groupId,'unitGroup'+i)}<label class="field">詳細內容<textarea name="unitNote${i}" maxlength="3000" rows="2">${esc(u.note)}</textarea></label></fieldset>`).join(''):''}`;
   }else if((action==='add-units'||action==='insert-unit')&&subject){id='review-units-form';body=groupSelect(subject,unit?.groupId||b.dataset.group,'groupId')+'<label class="field">章節／主題（每行一項）<textarea name="titles" required rows="8" maxlength="10000"></textarea></label><p class="muted">'+(unit?'將插入在「'+esc(unit.title)+'」之後。':'新增至選擇的群組。')+'每次最多 100 項，每科最多 500 項。</p>';
  }else if((action==='new-group'||action==='edit-group')&&subject){id='review-group-form';const group=subject.groups?.find(g=>g.id===b.dataset.group);body='<label class="field">章節群組名稱<input name="name" required maxlength="80" value="'+esc(group?.name)+'" placeholder="例如：第一章 貨幣時間價值"></label>';
  }else if(action==='edit-unit'&&unit){id='review-unit-form';body=`<label class="field">章節／主題<input name="title" required maxlength="120" value="${esc(unit.title)}"></label>${groupSelect(subject,unit.groupId,'groupId')}<label class="field">詳細內容<textarea name="note" maxlength="3000" rows="5">${esc(unit.note)}</textarea></label>${subject.stages.map((label,i)=>`<label class="field">${esc(label)}完成日期<input name="date${i}" type="date" min="2000-01-01" max="2099-12-31" value="${unit.dates[i]||''}"></label>`).join('')}<p class="muted">留空表示尚未完成。</p>`;
  }else return;
  showPanel(({ 'new-subject':'新增複習科目','edit-subject':'批次修改','add-units':'新增章節／主題','edit-unit':'修改複習內容','insert-unit':'在中間插入','new-group':'新增章節群組','edit-group':'修改章節群組'})[action],`<form class="form" id="${id}">${body}<p class="error" role="alert"></p><div class="actions"><button type="button" data-action="close">取消</button><button type="submit" class="primary">儲存</button></div></form>`);
  wireStages(document.getElementById(id),action==='new-subject'?null:subject);
  document.getElementById(id).addEventListener('submit',async e=>{
   e.preventDefault();if(isSaving())return;const f=e.target,data=Object.fromEntries(new FormData(f));
   try{
    let updated;
    if(id==='review-subject-form'){
     const columns=[...f.querySelectorAll('[data-stage-origin]')].map(row=>({origin:action==='new-subject'||row.dataset.stageOrigin===''?null:Number(row.dataset.stageOrigin),name:row.querySelector('input').value}));
     updated=applyReviewColumns(action==='edit-subject'?subject:{id:uid(),semesterId:s.id,name:'',stages:[],units:[]},columns);updated.name=data.name.trim();
     if(action==='edit-subject')updated.units=updated.units.map((u,i)=>{const v={...u,title:data['unitTitle'+i].trim(),note:data['unitNote'+i]};if(data['unitGroup'+i])v.groupId=data['unitGroup'+i];else delete v.groupId;return v;});
    }else if(id==='review-units-form'){updated=insertReviewItems(subject,data.titles.split('\n').map(t=>t.trim()).filter(Boolean),action==='insert-unit'?unit.id:'',data.groupId);}
    else if(id==='review-group-form'){const groups=subject.groups||[],old=groups.find(g=>g.id===b.dataset.group);updated={...subject,groups:old?groups.map(g=>g.id===old.id?{...g,name:data.name.trim()}:g):groups.concat({id:uid(),name:data.name.trim()})};}
    else updated={...subject,units:subject.units.map(u=>{if(u.id!==unit.id)return u;const v={...u,title:data.title.trim(),note:data.note,dates:subject.stages.map((_,i)=>data['date'+i]||null)};if(data.groupId)v.groupId=data.groupId;else delete v.groupId;return v;})};
    if(await replace(updated)){chosenSubject=updated.id;dialog.close();render();}else f.querySelector('.error').textContent='儲存失敗，請重試。';
   }catch(error){f.querySelector('.error').textContent=error.message;}
  });
 });
}
