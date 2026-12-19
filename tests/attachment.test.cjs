"use strict";
const {readFileSync}=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),{test}=require("node:test"),path=require("node:path");
const ctx=vm.createContext({TextEncoder});
vm.runInContext(readFileSync(path.join(__dirname,"../extension/attachment.js"),"utf8")+"\nglobalThis.api={fileSpec,acceptsText,selectTransport,checkAttachment};",ctx);
const {fileSpec,acceptsText,selectTransport,checkAttachment}=ctx.api;
test("preserves UTF-8 byte size and timestamp",()=>{const x=fileSpec("á😀\n",0,"deadbeef");assert.equal(x.bytes,7);assert.equal(x.name,"clipboard-19700101T000000Z-deadbeef.txt");assert.equal(x.type,"text/plain");});
test("rejects empty or whitespace clipboard",()=>{for(const x of ["","  \n",null])assert.equal(fileSpec(x,0,"deadbeef").reason,"empty-clipboard");});
test("limits payload by bytes",()=>assert.equal(fileSpec("éé",0,"deadbeef",3).reason,"clipboard-too-large"));
test("rejects unsafe filename nonce",()=>assert.equal(fileSpec("x",0,"../foo").ok,false));
test("accept filters",()=>{for(const x of ["",".txt","text/plain","image/png, .TXT","text/*"])assert.equal(acceptsText(x),true);assert.equal(acceptsText("image/*"),false);});
const input=(index,extra={})=>({index,name:"",accept:".txt",disabled:false,occupied:false,...extra});
test("prefers uniquely named Gemini input",()=>assert.equal(selectTransport([input(0),input(1,{name:"Filedata"})]).index,1));
test("ambiguous inputs use file-only paste",()=>assert.equal(selectTransport([input(0),input(1)]).kind,"drop-file"));
test("nearby input wins only with a clear distance gap",()=>{
 assert.equal(selectTransport([input(0,{distance:4}),input(1,{distance:9})]).index,0);
 assert.equal(selectTransport([input(0,{distance:4}),input(1,{distance:5})]).kind,"drop-file");
 assert.equal(selectTransport([input(0,{distance:20})]).kind,"drop-file");
});
test("no viable input uses file-only paste",()=>assert.equal(selectTransport([input(0,{accept:"image/*"}),input(1,{occupied:true}),input(2,{disabled:true})]).kind,"drop-file"));
const e={sameComposer:true,filenameVisible:true,busy:false,blocked:false,draftChanged:false,expired:false};
test("requires filename and no upload activity",()=>{assert.equal(checkAttachment(e),"attached");assert.equal(checkAttachment({...e,busy:true}),"pending");assert.equal(checkAttachment({...e,filenameVisible:false}),"pending");});
test("timeout without filename is unconfirmed",()=>assert.equal(checkAttachment({...e,filenameVisible:false,expired:true}),"unconfirmed"));
test("navigation, draft changes and blocked site interrupt",()=>{for(const x of [{sameComposer:false},{draftChanged:true},{blocked:true}])assert.equal(checkAttachment({...e,...x}),"interrupted");});
test("file transfer uses clean content constructors before page wrappers",async()=>{
 let sent=false;
 class CleanFile{constructor(bits,name,options){this.name=name;this.bits=bits;this.type=options.type;}}
 class Transfer{constructor(){this.files=[];this.items={add:f=>this.files.push(f)};}}
 const parent={},editor={parentElement:parent};
 const input={disabled:false,accept:".txt",name:"Filedata",parentElement:parent,closest:()=>null,dispatchEvent(e){if(e.type==="change")sent=true;}};
 class Input{set files(v){this._files=v;}get files(){return this._files;}}
 Object.setPrototypeOf(input,Input.prototype);input.files=[];
 const local=vm.createContext({File:CleanFile,DataTransfer:Transfer,HTMLInputElement:Input,
  Event:class{constructor(type){this.type=type;}},window:{wrappedJSObject:{File:class{constructor(){throw Error("page wrapper");}}}},
  document:{querySelectorAll:()=>[input]},selectors:{assistant:"assistant",user:"user"},
  attachmentEvidence:()=>({sameComposer:true,filenameVisible:true,busy:false}),setTimeout});
 vm.runInContext(readFileSync(path.join(__dirname,"../extension/attachment.js"),"utf8")+"\nglobalThis.upload=uploadTextAttachment;",local);
 local.attachmentEvidence=()=>({sameComposer:true,filenameVisible:true,busy:false});
 const r=await local.upload("hello",{name:"results.txt",type:"text/plain"},editor, "/app/a","");
 assert.equal(r.ok,true,JSON.stringify(r));assert.equal(sent,true);assert.equal(input.files[0].name,"results.txt");
});
test("upload reports the failed step without exposing result text",async()=>{
 const local=vm.createContext({window:{},document:{querySelectorAll:()=>[]},setTimeout});
 vm.runInContext(readFileSync(path.join(__dirname,"../extension/attachment.js"),"utf8")+"\nglobalThis.upload=uploadTextAttachment;",local);
 const r=await local.upload("private",{name:"results.txt",type:"text/plain"},{}, "/app/a","");
 assert.equal(r.ok,false);assert.equal(r.reason,"create-file-Error");
});

test("a unique Gemini Filedata input can be selected across component boundaries",()=>{
 assert.equal(selectTransport([input(0,{name:"Filedata",distance:30}),input(1,{distance:3})]).index,0);
});
test("upload menu intercepts the synthetic file picker and assigns the approved file",async()=>{
 let listener=null,changes=[],prevented=false;
 class Input{constructor(){this.tagName="INPUT";this.type="file";this.accept=".txt";this.disabled=false;this._files=[];}
  get files(){return this._files;}set files(v){this._files=v;}
  dispatchEvent(e){changes.push(e.type);}}
 const fileInput=new Input(),control=label=>({getAttribute:k=>k==="aria-label"?label:null});
 const add=control("Add files"),upload=control("Upload files");
 upload.click=()=>listener({isTrusted:false,composedPath:()=>[fileInput],preventDefault(){prevented=true;},stopImmediatePropagation(){}});
 add.click=()=>{};
 const win={addEventListener:(_,fn)=>{listener=fn;},removeEventListener:()=>{listener=null;}};
 const ctx=vm.createContext({window:win,HTMLInputElement:Input,Event:class{constructor(type){this.type=type;}},
  document:{},location:{pathname:"/app/a"},queueMicrotask,setTimeout:fn=>{queueMicrotask(fn);},
  allVisible:(_,selector)=>selector.startsWith("button")?[add]:[upload],
  outsideHistory:()=>true,resolveComposer:()=>({}),composerText:()=>"",uploadFileInputs:()=>[]});
 vm.runInContext(readFileSync(path.join(__dirname,"../extension/attachment.js"),"utf8")+"\nglobalThis.menu=tryGeminiUploadMenu;",ctx);
 ctx.uploadFileInputs=()=>[];ctx.treeDistance=()=>1;ctx.outsideHistory=()=>true;
 const r=await ctx.menu({files:[{name:"result.txt"}]},{},"/app/a","");
 assert.equal(r.attempted,true);assert.equal(r.failed,false);assert.equal(prevented,true);
 assert.deepEqual(changes,["input","change"]);assert.equal(fileInput.files[0].name,"result.txt");assert.equal(listener,null);
});
