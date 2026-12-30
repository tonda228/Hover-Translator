const provider = document.getElementById("provider");
const source = document.getElementById("source");
const target = document.getElementById("target");
const access = document.getElementById("access");
const notice = document.getElementById("notice");
for (const option of target.options) source.add(option.cloneNode(true));

function permission() {
  const origin = provider.value === "memory" ? "https://api.mymemory.translated.net/*" : "https://translate.googleapis.com/*";
  return {origins:[origin]};
}
function render() {
  const instant = get("alt").checked;
  get("delay").parentElement.hidden = instant;
  get("wordKeys").textContent = instant ? "Alt + Hover" : "Hover";
  get("sentenceKeys").textContent = instant ? "Alt + Shift" : "Shift";
  get("aiKeys").textContent = instant ? "Alt + Ctrl + Shift" : "Ctrl + Shift";
  const current = provider.value;
  const memory = current === "memory";
  source.parentElement.hidden = !memory;
  const service = provider.selectedOptions[0].text;
  notice.textContent = memory
    ? "Text is sent to MyMemory. Choose the source language above. Usage limits apply."
    : "Text is sent to Google Translate, which detects the source language automatically.";
  access.textContent = "Allow access to " + service;
  access.hidden = true;
  chrome.permissions.contains(permission(), allowed => {
    if (provider.value === current) access.hidden = allowed;
  });
}
access.onclick = () => chrome.permissions.request(permission(), allowed => {
  if (chrome.runtime.lastError || !allowed) access.textContent = "Access required · Try again";
  else render();
});
chrome.storage.local.get(defaults, settings => {
  for (const [key, value] of Object.entries(settings)) {
    const field = document.getElementById(key);
    if (!field) continue;
    const prop = typeof value === "boolean" ? "checked" : "value";
    field[prop] = value;
    field.onchange = () => {
      const changes = {[key]:field[prop]};
      if (provider.value === "memory" && source.value === target.value) {
        const other = field === source ? target : source;
        other.value = settings[key] && key !== "provider" ? settings[key] : target.value === "en" ? "ru" : "en";
        changes[other.id] = other.value;
      }
      Object.assign(settings,changes);
      chrome.storage.local.set(changes);
      render();
    };
  }
  render();
});
function updateFolders(db) { options(get("folder"),db); }
function folderError(e) { get("folderError").textContent=e.message; }
library("read").then(updateFolders).catch(folderError);
get("folder").onchange=e=>library("select",{id:e.target.value}).then(updateFolders).catch(folderError);
chrome.storage.onChanged.addListener(changes=>{if(changes.library?.newValue)updateFolders(changes.library.newValue)});
