const get = id=>document.getElementById(id);
function library(op,values={}) {
  return new Promise((resolve,reject)=>chrome.runtime.sendMessage({type:"library",op,...values}, reply=>{
    if (chrome.runtime.lastError || !reply || reply.error) reject(Error(reply?.error || "Reload the extension and try again."));
    else resolve(reply.db);
  }));
}
function options(field,db) {
  field.replaceChildren(...db.folders.map(f=>new Option(f.name+" ("+f.cards.length+")",f.id)));
  field.value=db.active;
}
