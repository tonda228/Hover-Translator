const field=id=>document.getElementById(id);
const mode=field("mode"),secret=field("secret"),test=field("test"),remove=field("remove");
let saved=false;
function status(text,error=false) {
  field("status").textContent=text;
  field("status").className=error?"error":"";
}
function controls(busy=false) {
  test.disabled=secret.disabled=busy;
  remove.disabled=mode.disabled=busy||!saved;

  secret.placeholder=saved?"Key saved · Paste a new key to replace it":"Paste your key here";
}
function send(action,key="") {
  return new Promise((resolve,reject)=>chrome.runtime.sendMessage({type:"aiSettings",action,key},r=>{
    if(chrome.runtime.lastError || !r || r.error) reject(Error(r?.error||"disconnected"));
    else resolve(r);
  }));
}
function persist() {
  chrome.storage.local.set({aiEnabled:mode.checked},()=>{
    if(chrome.runtime.lastError)status("Could not save your settings.",true);
  });
  controls();
}
mode.onchange=persist;
const errors={invalid:"Check your Gemini key.",missing:"Enter a key first.",access:"Allow access to the Gemini API to continue.",network:"Cannot reach Gemini. Check your connection.",timeout:"Gemini timed out.",region:"Gemini is unavailable in this region.",400:"Check the key and project settings.",401:"Invalid key.",403:"Check API access and key restrictions.",404:"Model unavailable for this project.",429:"Quota reached. Check the limits in AI Studio.",storage:"Could not access local storage.",empty:"Gemini did not return a complete translation."};
function fail(e) {status(errors[e.message]||"Could not verify Gemini. Check your project and retry.",true);controls()}
test.onclick=()=>{
  const key=secret.value.trim();
  if(!saved&&!key)return status("Enter a key first.",true);
  controls(true);
  status("Checking access…");
  chrome.permissions.request({origins:["https://generativelanguage.googleapis.com/*"]},async allowed=>{
    if(chrome.runtime.lastError || !allowed)return fail(Error("access"));
    status("Testing Gemini…");
    try {
      await send("test",key);
      if(!saved)mode.checked=true;
      saved=true;
      secret.value="";
      persist();
      status("Gemini is connected. Your key is saved locally.");
    }catch(e){fail(e)}
  });
};
remove.onclick=async()=>{
  if(!confirm("Remove the saved Gemini key from this browser?"))return;
  controls(true);
  try {
    await send("remove");saved=false;secret.value="";mode.checked=false;persist();status("Key removed. Gemini is off.");
  }catch(e){fail(e)}
};
controls(true);
chrome.storage.local.get({aiEnabled:false},async settings=>{
  try {
    saved=(await send("status")).saved;
    mode.checked=saved&&settings.aiEnabled;

    status(saved?"Key saved locally. Test to verify access.":"No key saved. The first successful test enables Ctrl + Shift.");
    controls();
  } catch(e){fail(e)}
});
