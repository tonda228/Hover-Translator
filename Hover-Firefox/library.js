let db, current, timer;
function notify(message) {
  clearTimeout(timer);
  get("status").textContent=message;
  timer=setTimeout(()=>get("status").textContent="",4500);
}
function node(tag,text) {
  const item=document.createElement(tag);
  item.textContent=text;
  return item;
}
async function update(op,data) {
  try {
    await library(op,data);
    draw(await library("read"));
    get("modal").close();
  } catch(e) {
    if(get("modal").open) get("warning").textContent=e.message;
    else notify(e.message);
  }
}
function draw(data) {
  if(current?.id!==data.active) get("search").value="";
  db=data;
  current=db.folders.find(f=>f.id===db.active);
  get("folders").replaceChildren(...db.folders.map(f=>{
    const button=node("button",f.name);
    button.append(node("span",f.cards.length));
    if(f===current) button.className="active";
    button.onclick=()=>update("select",{id:f.id});
    return button;
  }));
  get("heading").textContent=current.name;
  get("delete").disabled=!!current.cards.length || db.folders.length===1;
  get("summary").textContent=current.name+" · "+current.cards.length+" cards";
  for(const key of ["quizlet","copyQuizlet","anki","csv","sheets"]) get(key).disabled=!current.cards.length;
  list();
}
function list() {
  const filter=get("search").value.trim().toLowerCase();
  const rows=current.cards.filter(c=>(c.front+" "+c.back).toLowerCase().includes(filter));
  get("cards").replaceChildren(...rows.map(card=>{
    const row=node("article","");
    const edit=node("button","Edit");
    edit.onclick=()=>openForm("edit",card);
    row.append(node("b",card.front),node("div",card.back),edit);
    return row;
  }));
  if(!rows.length) get("cards").append(node("article",filter ? "No matching cards." : "No cards yet. Save a translation with F2 or add a card here."));
}
function openForm(op,card) {
  const id=current.id;
  const isCard=op==="edit" || op==="save";
  get("caption").textContent={new:"New folder",rename:"Rename folder",edit:"Edit card",save:"New card",delete:"Delete empty folder?",remove:"Delete this card?"}[op];
  get("nameRow").hidden=!["new","rename"].includes(op);
  get("fields").hidden=!isCard;
  get("moveRow").hidden=get("remove").hidden=op!=="edit";
  get("warning").textContent=op==="delete"?current.name:op==="remove"?card.front:"";
  get("submit").textContent=["remove","delete"].includes(op)?"Delete":"Save";
  get("name").value=op==="rename"?current.name:"";
  get("front").value=card?.front||"";
  get("back").value=card?.back||"";
  options(get("destination"),db);
  get("remove").onclick=()=>openForm("remove",card);
  get("form").onsubmit=e=>{
    e.preventDefault();
    const to=get("destination").value;
    const values={id,card:card?.id,name:get("name").value,front:get("front").value,back:get("back").value,to};
    update(op==="edit" && to!==id ? "move" : op,values);
  };
  if(!get("modal").open) get("modal").showModal();
}
get("search").oninput=list;
get("cancel").onclick=()=>get("modal").close();
get("add").onclick=()=>openForm("save");
get("create").onclick=()=>openForm("new");
get("rename").onclick=()=>openForm("rename");
get("delete").onclick=()=>openForm("delete");
const flat=s=>s.replace(/[\t\r\n]+/g," ").trim();
const safe=s=>/^[=+@-]/.test(s)?"'"+s:s;
function rows(format,sep="\t") {
  return current.cards.map(c=>[c.front,c.back].map(s=>format(flat(s))).join(sep)).join("\n");
}
const manual=get("manual"), exportText=get("exportText");
function selectExport() {
  exportText.focus();
  exportText.select();
}
get("selectText").onclick=selectExport;
get("closeManual").onclick=()=>manual.close();
manual.onclose=()=>{exportText.value="";};
async function copyCards(quizlet) {
  const text=rows(quizlet?s=>s:safe);
  if (!text) return notify("Add cards before exporting.");
  const url=quizlet?"https://quizlet.new/":"https://sheets.google.com/";
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    exportText.value=text;
    get("openService").href=url;
    get("openService").textContent=quizlet?"Open Quizlet ↗":"Open Google Sheets ↗";
    manual.showModal();
    selectExport();
    let copied=false;
    try { copied=document.execCommand("copy"); } catch {}
    if (!copied) return;
    manual.close();
  }
  notify("Cards copied. Paste with Ctrl + V.");

}
function download(anki) {
  const content=anki ? "#separator:tab\n#html:false\n"+rows(s=>s.startsWith("#")?" "+s:s) :
    "\uFEFFTerm,Translation\n"+rows(s=>'"'+safe(s).replaceAll('"','""')+'"',",");
  const link=node("a","");
  link.href=URL.createObjectURL(new Blob([content],{type:"text/plain;charset=utf-8"}));
  link.download=current.name.replace(/[\\/:*?"<>|]/g,"_")+(anki?".txt":".csv");
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
get("copyQuizlet").onclick=()=>copyCards(true);
get("sampleQuizlet").onclick=()=>previewQuizlet("apple\tA fruit that grows on a tree\nriver bank\tThe land along the edge of a river");
get("quizlet").onclick=()=>previewQuizlet(rows(s=>s));
function previewQuizlet(text){

  if(!text)return;
  chrome.tabs.create({url:"about:blank",active:false},tab=>{
    if(chrome.runtime.lastError || !tab) return notify("Could not open Quizlet. Use Copy only.");
    const key="quizlet-"+tab.id;
    chrome.storage.session.set({[key]:{text,expires:Date.now()+120000}},()=>{
      if(chrome.runtime.lastError) {
        chrome.tabs.remove(tab.id);
        return notify("Could not prepare preview. Use Copy only.");
      }
      chrome.tabs.update(tab.id,{url:"https://quizlet.new/",active:true});
    });
  });
};
get("sheets").onclick=()=>copyCards(false);
get("anki").onclick=()=>download(true);
get("csv").onclick=()=>download(false);
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==="local" && changes.library?.newValue) draw(changes.library.newValue);
});
function showPage() {
  const exporting=location.hash==="#export";
  get("library").hidden=exporting;
  get("export").hidden=!exporting;
  get("tools").hidden=get("create").hidden=exporting;
  const active=exporting?"#export":"#library";
  for(const link of document.querySelectorAll("header a")) {
    if(link.hash===active) {
      link.setAttribute("aria-current","page");
      document.title="Hover · "+link.textContent;
    } else link.removeAttribute("aria-current");
  }
  window.scrollTo(0,0);
}
window.addEventListener("hashchange",showPage);
showPage();
library("read").then(draw).catch(e=>notify(e.message));
