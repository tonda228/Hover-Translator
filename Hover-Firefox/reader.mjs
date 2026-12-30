import {getDocument,GlobalWorkerOptions,TextLayer} from "./pdfjs/legacy/build/pdf.min.mjs";
const $=id=>document.getElementById(id);
const base=chrome.runtime.getURL("pdfjs/");
GlobalWorkerOptions.workerSrc=base+"legacy/build/pdf.worker.min.mjs";
const viewer=$("viewer"), sheet=$("sheet");
let doc, loading, active, token=0, pageNo=1, zoom=null, scale=1, fetcher;
function status(text="") {
  $("status").textContent=text;
  $("status").hidden=!text;
}
function folder(data) {
  $("folder").textContent="Save to · "+(data?.folders.find(f=>f.id===data.active)?.name || "Inbox");
}
chrome.storage.local.get("library",data=>folder(data.library));
chrome.storage.onChanged.addListener(changes=>{if(changes.library)folder(changes.library.newValue)});

// Reconstruct reading order without using the absolutely positioned spans as paragraphs.
function indexText(layer) {
  const ranges=new WeakMap();
  let block={text:""}, prev;
  for(const span of layer.textDivs) {
    const node=span.firstChild;
    if(!node || !node.data)continue;
    const rect=span.getBoundingClientRect();
    let join="";
    if(prev) {
      const height=Math.max(prev.height,rect.height,1);
      const dy=rect.top-prev.top;
      if(dy>height*1.85 || dy< -height*.65 || (Math.abs(dy)<height*.5 && rect.left-prev.right>height*4)) block={text:""};
      else if(dy>height*.55 && /\p{L}[-\u00ad]$/u.test(block.text) && /^\p{Ll}/u.test(node.data))
        block.text=block.text.slice(0,-1);
      else if(dy>height*.55 || rect.left-prev.right>height*.12) join=" ";
    }
    block.text+=join;
    ranges.set(node,{block,start:block.text.length});
    block.text+=node.data;
    prev=rect;
  }
  window.hoverPdfRanges=ranges;
  return !!prev;
}
async function render(n=pageNo) {
  if(!doc)return;
  const id=++token;
  active?.cancel();
  window.dispatchEvent(new Event("hover-page-change"));
  pageNo=Math.max(1,Math.min(doc.numPages,Math.trunc(n)||1));
  $("page").value=pageNo;
  $("prev").disabled=pageNo===1;
  $("next").disabled=pageNo===doc.numPages;
  status("Rendering page…");
  try {
    const page=await doc.getPage(pageNo);
    if(id!==token)return;
    const natural=page.getViewport({scale:1});
    scale=zoom || Math.max(.1,Math.min((viewer.clientWidth-62)/natural.width,2));
    const viewport=page.getViewport({scale});
    const {width,height}=viewport;
    const density=Math.min(devicePixelRatio,Math.sqrt(15000000/(width*height)),8192/Math.max(width,height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.ceil(width*density);
    canvas.height=Math.ceil(height*density);
    $("fit").textContent=zoom?Math.round(scale*100)+"% · Fit":"Fit width";
    const text=document.createElement("div");
    text.className="textLayer";
    sheet.style.setProperty("--total-scale-factor",scale*(page.userUnit||1));
    sheet.style.width=width+"px";
    sheet.style.height=height+"px";
    sheet.hidden=false;
    sheet.replaceChildren(canvas,text);
    viewer.scrollTo(0,0);
    active=page.render({canvasContext:canvas.getContext("2d"),viewport,transform:[density,0,0,density,0,0]});
    await active.promise;
    if(id!==token)return;
    const layer=new TextLayer({container:text,viewport,textContentSource:page.streamTextContent()});
    await layer.render();
    if(id!==token)return;
    status(indexText(layer)?"":"No selectable text on this page. Scanned pages require OCR.");
    page.cleanup();
  } catch(e) {
    if(id===token)status("Could not display this page. Try another page or reopen the PDF.");
    console.warn(e.name);
  }
}
async function load(file,url) {
  const id=++token;
  active?.cancel();
  fetcher?.abort();
  loading?.destroy();
  loading=doc=null;
  $("controls").hidden=sheet.hidden=true;
  $("welcome").hidden=false;
  $("name").textContent="PDF reader";
  status("Opening PDF…");
  try {
    let bytes,name;
    if(file) {name=file.name;bytes=await file.arrayBuffer()}
    else {
      const link=new URL(url);
      if(link.protocol!=="https:" || link.username || link.password)throw Error();
      name=link.pathname.split("/").pop()||"Document.pdf";
      fetcher=new AbortController();
      const response=await fetch(link,{credentials:"omit",referrerPolicy:"no-referrer",signal:fetcher.signal});
      if(!response.ok)throw Error();
      bytes=await response.arrayBuffer();
    }
    if(id!==token)return;
    loading=getDocument({data:new Uint8Array(bytes),isEvalSupported:false,useWasm:false,
      cMapUrl:base+"cmaps/",cMapPacked:true,standardFontDataUrl:base+"standard_fonts/",wasmUrl:base+"wasm/"});
    loading.onPassword=update=>{
      const password=prompt("Enter the PDF password");
      if(password===null){loading.destroy();status("Opening cancelled.")}
      else update(password);
    };
    const result=await loading.promise;
    if(id!==token)return;
    doc=result;
    $("name").textContent=name;
    document.title=name+" · Hover";
    $("controls").hidden=false;
    $("welcome").hidden=true;
    $("page").max=$("total").textContent=doc.numPages;
    zoom=null;
    render(1);
  } catch(e) {
    if(id===token)status(url?"Could not open this link. Download the PDF and choose Open PDF.":"Unable to open this file. Choose a valid PDF.");
  }
}
$("open").onclick=$("choose").onclick=()=>$("file").click();
$("file").onchange=e=>{const file=e.target.files[0];if(file)load(file);e.target.value=""};
$("link").onclick=()=>$("dialog").showModal();
$("cancel").onclick=()=>$("dialog").close();
$("form").onsubmit=e=>{e.preventDefault();$("dialog").close();load(null,$("url").value)};
document.addEventListener("dragover",e=>e.preventDefault());
document.addEventListener("drop",e=>{e.preventDefault();const file=e.dataTransfer.files[0];if(file)load(file)});
$("prev").onclick=()=>render(pageNo-1);
$("next").onclick=()=>render(pageNo+1);
$("page").onchange=e=>{render(Number(e.target.value));e.target.blur()};
$("page").onkeydown=e=>{if(e.key==="Enter")e.target.blur()};
$("fit").onclick=()=>{zoom=null;render()};
for(const [id,factor] of [["plus",1.2],["minus",1/1.2]])$(id).onclick=()=>{zoom=Math.min(5,Math.max(.15,scale*factor));render()};
addEventListener("keydown",e=>{
  if(!doc||e.target.matches("input")||$("dialog").open||e.ctrlKey||e.altKey||e.shiftKey)return;
  if(e.key==="ArrowLeft")$("prev").click();
  if(e.key==="ArrowRight")$("next").click();
});
let resize;
addEventListener("resize",()=>{clearTimeout(resize);if(!zoom)resize=setTimeout(()=>render(),180)});
