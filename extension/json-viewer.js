"use strict";
// Read JSON rendered as code or an expandable tree, including Firefox shadow roots.
(function(){
 function parseTree(text,validate){
  if(typeof text!=="string"||text.length>65536)return [];
  const found=[];
  function space(i){while(/\s/.test(text[i]||"")&&i<text.length)i++;return i;}
  function value(start,depth=0){
   if(depth>16)throw Error();
   let i=space(start),c=text[i];
   if(c==='"'){
    let j=i+1;for(;j<text.length;j++){if(text[j]==="\\"){j++;continue;}if(text[j]==='"')break;}
    if(j>=text.length)throw Error();
    return {value:JSON.parse(text.slice(i,j+1)),end:j+1};
   }
   if(c==="{"||c==="["){
    const object=c==="{",out=object?Object.create(null):[],end=object?"}":"]";
    i=space(i+1);
    // A collapsed empty tree object explicitly reports zero keys.
    if(object&&(text.startsWith("…",i)||text.startsWith("...",i))){
     i=space(i+(text[i]==="…"?1:3));
     if(text[i]!=="}"||!/^\s*0\s+keys?\b/i.test(text.slice(i+1)))throw Error();
     return {value:out,end:i+1+(/^\s*0\s+keys?\b/i.exec(text.slice(i+1))?.[0].length||0)};
    }
    if(text[i]===end)return {value:out,end:i+1};
    for(let n=0;n<256;n++){
     let key;
     if(object){
      if(text[i]==='"'){const k=value(i,depth+1);key=k.value;i=space(k.end);}
      else {const m=/^[A-Za-z_$][\w$-]*/.exec(text.slice(i));if(!m)throw Error();key=m[0];i=space(i+key.length);}
      if(text[i]!==":"||["__proto__","constructor","prototype"].includes(key))throw Error();
      i++;
     }
     const v=value(i,depth+1);if(object)out[key]=v.value;else out.push(v.value);
     i=space(v.end);if(text[i]===end)return {value:out,end:i+1+(object?(/^\s*\d+\s+keys?\b/i.exec(text.slice(i+1))?.[0].length||0):0)};
     if(text[i]===","){i=space(i+1);continue;}
     // Tree rows have no comma separators.
     if(object&&/^(?:"(?:[^"\\]|\\.)*"|[A-Za-z_$][\w$-]*)\s*:/.test(text.slice(i)))continue;
     throw Error();
    }
    throw Error();
   }
   const m=/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(i));
   if(!m)throw Error();return {value:JSON.parse(m[0]),end:i+m[0].length};
  }
  const keys=/(?:"(geminova_tools?)"|\b(geminova_tools?)\b)\s*:/g;let match;
  while((match=keys.exec(text))&&found.length<16){
   try{
    const v=value(keys.lastIndex);
    const request=validate({[match[1]||match[2]]:v.value});
    if(request){found.push(...[request].flat());keys.lastIndex=v.end;}
   }catch{}
  }
  return found;
 }
 function shadow(n){
  try{return n.openOrClosedShadowRoot||n.shadowRoot||null;}catch{return null;}
 }
 function walk(root,limit=4000){
  const result=[],stack=[root],seen=new Set();
  while(stack.length&&result.length<limit){
   const n=stack.pop();if(!n||seen.has(n))continue;seen.add(n);
   if(n.nodeType===1){
    if(n.matches?.("script,style,template,[hidden],[aria-hidden='true']"))continue;
    const s=shadow(n);if(s)stack.push(s);
   }
   result.push(n);
   const children=n.childNodes||[];
   for(let i=children.length-1;i>=0;i--)stack.push(children[i]);
  }
  return result;
 }
 function textOf(nodes,separator){
  let text="",count=0;
  for(const n of nodes)if(n.nodeType===3&&n.nodeValue){
   text+= (count++?separator:"")+n.nodeValue;
   if(text.length>65536)return "";
  }
  return text;
 }
 function unique(requests){
  const map=new Map();
  for(const r of requests)map.set(JSON.stringify(r),r);
  return [...map.values()];
 }
 function scan(root,validate){
  if(!root)return [];
  const nodes=walk(root),found=[];
  for(const n of nodes){
   if(n.nodeType!==1)continue;
   if(n.matches?.("pre,code,.cm-content,.monaco-editor .view-lines,textarea[readonly]")){
    for(const t of [n.value,n.innerText,n.textContent]){
     if(typeof t!=="string"||t.length>16384)continue;
     try{const r=validate(JSON.parse(t));if(r)found.push(...[r].flat());}catch{}
    }
   }
  }
  // Tree viewers split keys and values across elements and shadow roots.
  for(const sep of [""," "]){
   const t=textOf(nodes,sep);
   if(t.includes("geminova_tool"))found.push(...parseTree(t,validate));
  }
  return unique(found);
 }
 function hint(root){
  const nodes=walk(root);
  return [""," "].some(sep=>textOf(nodes,sep).includes("geminova_tool"));
 }
 function codeTab(root){
  const buttons=tabs(root),label=n=>(n.getAttribute("aria-label")||n.textContent||"").trim().toLowerCase();
  const code=buttons.filter(n=>label(n)==="code"&&n.getAttribute("aria-selected")!=="true");
  return code.length===1&&buttons.some(n=>label(n)==="tree")?code[0]:null;
 }
 async function prepare(root,validate,allowSwitch=false){
  let requests=scan(root,validate);
  if(requests.length||!allowSwitch||!hint(root))return requests;
  const tab=codeTab(root);if(!tab)return requests;
  tab.click();
  for(let i=0;i<8;i++){
   await new Promise(r=>setTimeout(r,100));
   requests=scan(root,validate);if(requests.length)return requests;
  }
  return requests;
 }
 function frames(root){return walk(root).filter(n=>n.nodeType===1&&n.matches?.("iframe")).slice(0,8);}
 function tabs(root){return walk(root).filter(n=>n.nodeType===1&&n.matches?.('[role="tab"],button'));}
 const api={parseTree,walk,scan,frames,tabs,unique,hint,codeTab,prepare};
 globalThis.geminovaJsonViewer=api;
 if(typeof module!=="undefined")module.exports=api;
})();
