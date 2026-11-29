import {deriveWeek, weekOf, weekDates, withinPeriod, isVacation, displayTime, uid, localToday} from './core.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let chosenDate = '';
export function selectTodoDate(date){chosenDate=date;}
const bounds = s => [isVacation(s) ? s.startDate : weekDates(s,1)[0],isVacation(s) ? s.endDate : weekDates(s,s.totalWeeks)[6]];
const events = (state,s,date) => deriveWeek(state,s,weekOf(s,date)).filter(e => e.date === date && !e.cancelled);
export function todoView(state,s) {
  const [min,max] = bounds(s);
  if (!chosenDate || chosenDate < min || chosenDate > max) {
    const today = localToday();
    chosenDate = today >= min && today <= max ? today : weekDates(s,state.selectedWeek).find(d => withinPeriod(s,d));
  }
  const list = (state.todos || []).filter(t => t.semesterId === s.id && (t.date === chosenDate || t.date === ''));
  const dayEvents = events(state,s,chosenDate);
  const groups = new Map();
  for (const todo of list) {
    const key = todo.date === '' ? 'undated' : todo.eventKey || '';
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(todo);
  }
  return `<section class="todos"><div class="page-heading"><h1>每日待辦</h1><button class="primary" data-todo="new">＋ 新增待辦</button></div><div class="card todo-date"><label class="field">日期<input id="todo-date" type="date" value="${chosenDate}" min="${min}" max="${max}"></label><span role="status">${list.filter(t => t.completed).length} / ${list.length} 已完成</span></div>${list.length ? [...groups].map(([key,items]) => {
    const event = dayEvents.find(e => e.key === key);
    const label = key === 'undated' ? '無日期待辦' : !key ? '未連結時段' : event ? `${displayTime(event.startTime)}–${displayTime(event.endTime)} · ${event.title}` : '原時段已刪除、停課或移至其他日期';
    return `<section class="card todo-group"><h2>${esc(label)}</h2>${items.map(t => `<div class="todo-item ${t.completed ? 'done' : ''}"><button class="todo-check" data-todo="toggle" data-id="${t.id}" role="checkbox" aria-checked="${t.completed}" aria-label="${esc(t.title)}">${t.completed ? '✓' : '○'}</button><button class="todo-detail" data-todo="view" data-id="${t.id}"><strong>${esc(t.title)}</strong>${t.note ? `<span>${esc(t.note)}</span>` : ''}<small>${t.dueTime?esc(t.dueTime)+' 前 · ':''}查看資訊</small></button></div>`).join('')}</section>`;
  }).join('') : '<div class="card todo-group"><p>當天沒有待辦事項。</p></div>'}</section>`;
}
export function setupTodos({getState,getSemester,commit,render,showPanel,dialog,isSaving}) {
  function edit(todo,seed={}) {
    const s=getSemester(), [min,max]=bounds(s);if(!chosenDate||chosenDate<min||chosenDate>max)chosenDate=weekDates(s,getState().selectedWeek).find(d=>withinPeriod(s,d));
    showPanel(todo ? '編輯待辦' : '新增待辦', `<form id="todo-form" class="form" data-id="${todo?.id || ''}"><label class="field">待辦內容<input name="title" required maxlength="120" value="${esc(todo?.title??seed.title)}" placeholder="例如：繳交期中報告"></label><label class="check"><input type="checkbox" name="undated" ${(todo?.date === '' || (!todo&&seed.undated)) ? 'checked' : ''}>不指定日期</label><label class="field">日期<input type="date" name="date" required min="${min}" max="${max}" value="${todo?.date || chosenDate}"></label>${todo?.dueTime?'<label class="field">截止時間<input name="dueTime" type="time" step="1800" value="'+esc(todo.dueTime)+'"></label>':''}<label class="field">連結當日時段（選填）<select name="eventKey"></select></label><label class="field">細項／備註<textarea name="note" maxlength="3000" placeholder="列出要完成或繳交的細項">${esc(todo?.note??seed.note)}</textarea></label><label class="check"><input type="checkbox" name="showInWidget" ${todo?.showInWidget ? 'checked' : ''}>顯示於 Android 待辦小工具（含無日期待辦）</label><label class="check"><input type="checkbox" name="completed" ${todo?.completed ? 'checked' : ''}>已完成</label><p class="error" role="alert"></p><div class="actions">${todo ? `<button type="button" class="danger" data-todo="delete" data-id="${todo.id}">刪除待辦</button>` : ''}<button type="button" data-action="close">取消</button><button class="primary" type="submit">儲存待辦</button></div></form>`);
    const form=document.querySelector('#todo-form');
    const populate = (key='') => {
      const options=!form.elements.undated.checked && form.elements.date.value && form.elements.date.validity.valid ? events(getState(),s,form.elements.date.value) : [];
      form.elements.eventKey.innerHTML='<option value="">不連結時段</option>'+options.map(e => `<option value="${e.key}">${esc(displayTime(e.startTime)+'–'+displayTime(e.endTime)+' · '+e.title)}</option>`).join('')+(key && !options.some(e => e.key === key) ? `<option value="${esc(key)}">原時段已不存在（保留連結）</option>` : '');
      form.elements.eventKey.value=key;
    };
    const updateDate=()=>{const noDate=form.elements.undated.checked;form.elements.date.disabled=noDate;form.elements.date.required=!noDate;form.elements.eventKey.disabled=noDate;populate(noDate?'':todo?.eventKey);};
    updateDate();form.elements.undated.addEventListener('change',updateDate);
    form.elements.date.addEventListener('change',() => populate());
    form.addEventListener('submit',async e => {
      e.preventDefault(); if (isSaving()) return;
      const data=new FormData(form),next=structuredClone(getState());
      const item={...todo,id:todo?.id || uid(),semesterId:s.id,date:data.has('undated')?'':String(data.get('date')),title:String(data.get('title')).trim(),note:String(data.get('note')),completed:data.has('completed'),showInWidget:data.has('showInWidget')};
      delete item.eventKey; if (data.get('eventKey')) item.eventKey=String(data.get('eventKey')); if(item.date===''||!data.get('dueTime'))delete item.dueTime;else item.dueTime=String(data.get('dueTime'));
      next.todos=(next.todos || []).filter(t => t.id !== item.id).concat(item);
      chosenDate=item.date;
      try { if(await commit(next,'待辦已儲存')) dialog.close(); }
      catch(error) { form.querySelector('.error').textContent=error.message; }
    });
  }
  document.addEventListener('change',e => {
    if(e.target.id==='todo-date' && e.target.validity.valid && e.target.value) {chosenDate=e.target.value;render();}
  });
  document.addEventListener('click',async e => {
    const button=e.target.closest('[data-todo]'); if(!button || isSaving()) return;
    const state=getState(),s=getSemester();
    const todo=(state.todos || []).find(t => t.id===button.dataset.id && t.semesterId===s.id);
    if(button.dataset.todo==='new') return edit();
    if(!todo) return;
    if(button.dataset.todo==='view') {
      const event=todo.date?events(state,s,todo.date).find(e=>e.key===todo.eventKey):null;
      showPanel('待辦資訊',`<article class="event-info"><h2>${esc(todo.title)}</h2><dl><dt>日期</dt><dd>${esc(todo.date||'不指定日期')}</dd>${todo.dueTime?'<dt>截止時間</dt><dd>'+esc(todo.dueTime)+' 前</dd>':''}<dt>狀態</dt><dd>${todo.completed?'已完成':'未完成'}</dd><dt>連結時段</dt><dd>${event?esc(displayTime(event.startTime)+'–'+displayTime(event.endTime)+' · '+event.title):todo.eventKey?'原時段已不存在':'未連結'}</dd><dt>詳細內容</dt><dd class="preserve-lines">${esc(todo.note||'尚未填寫')}</dd><dt>小工具</dt><dd>${todo.showInWidget?'顯示':'不顯示'}</dd></dl><div class="actions"><button data-todo="edit" data-id="${todo.id}" class="primary">修改待辦</button><button data-todo="card-toggle" data-id="${todo.id}">${todo.completed?'改為未完成':'標記完成'}</button></div></article>`);return;
    }
    if(button.dataset.todo==='edit') return edit(todo);
    const next=structuredClone(state);
    if(button.dataset.todo==='delete') {
      if(!confirm('確定刪除此待辦？')) return;
      next.todos=next.todos.filter(t => t.id!==todo.id);
      if(await commit(next,'待辦已刪除')) dialog.close();
    } else {
      next.todos=next.todos.map(t => t.id===todo.id ? {...t,completed:!t.completed} : t);
      if(await commit(next,'') && button.dataset.todo==='card-toggle')dialog.close();
    }
  });
  return seed=>edit(null,seed);
}
