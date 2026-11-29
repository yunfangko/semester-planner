import {uid} from './core.js';
export function moveReviewItem(subject,id,direction,groups=false){
 const next=structuredClone(subject),list=groups?(next.groups||[]):next.units;
 const from=list.findIndex(u=>u.id===id);if(from<0||![1,-1].includes(direction))throw Error('無法移動這個項目。');
 const siblings=groups?list:list.filter(u=>(u.groupId||'')===(list[from].groupId||'')),index=siblings.findIndex(u=>u.id===id),other=siblings[index+direction];
 if(other){const to=list.findIndex(u=>u.id===other.id);[list[from],list[to]]=[list[to],list[from]];}return next;
}
export function insertReviewItems(subject,titles,afterId='',groupId=''){
 const next=structuredClone(subject),anchor=next.units.find(u=>u.id===afterId);
 if(afterId&&!anchor)throw Error('插入位置已不存在。');
 if(groupId&&!next.groups?.some(g=>g.id===groupId))throw Error('群組已不存在。');
 if(!titles.length||titles.length>100||next.units.length+titles.length>500||titles.some(t=>!t.trim()||t.length>120))throw Error('每次 1–100 項、每科最多 500 項，每項最多 120 字。');
 const items=titles.map(title=>({id:uid(),title:title.trim(),note:'',...(groupId?{groupId}:{}),dates:subject.stages.map(()=>null)}));
 next.units.splice(anchor?next.units.indexOf(anchor)+1:next.units.length,0,...items);return next;
}
export function applyReviewColumns(subject,columns){
 if(columns.length<1||columns.length>12||columns.some(c=>!c.name.trim()||c.name.trim().length>20))throw Error('請保留 1–12 欄，每欄名稱最多 20 字。');
 const old=columns.filter(c=>c.origin!==null).map(c=>c.origin);
 if(old.some(i=>!Number.isInteger(i)||i<0||i>=subject.stages.length)||new Set(old).size!==old.length)throw Error('進度欄位來源無效。');
 return {...subject,stages:columns.map(c=>c.name.trim()),units:subject.units.map(u=>({...u,dates:columns.map(c=>c.origin===null?null:u.dates[c.origin])}))};
}
