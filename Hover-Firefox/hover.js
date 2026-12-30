(() => {
  let prefs, point, timer, generation = 0, host, box, title, output;
  const segmenter = new Intl.Segmenter(undefined, {granularity:"word"});
  const captions = ".caption-window,.ytp-caption-segment,.player-timedtext,.vjs-text-track-display,.plyr__captions,.shaka-text-container,.jw-captions,.dplayer-subtitle,.art-subtitle,.subtitles,.subtitle-line,[data-a-target='player-overlay-captions']";
  const privateFields = "input,textarea,select,[contenteditable],[role=textbox],[role=searchbox],[translate=no]";
  const hit = (r,x,y) => x >= r.left && x < r.right && y >= r.top && y < r.bottom;
  const clean = s => s.replace(/\s+/gu," ").trim();
  const sentences = new Intl.Segmenter(undefined, {granularity:"sentence"});
  // Walk outward from the word, crossing inline markup but stopping at block boundaries.
  function adjacent(anchor, backwards) {
    const sibling = backwards ? "previousSibling" : "nextSibling";
    const child = backwards ? "lastChild" : "firstChild";
    let node = anchor, text = "";
    const inline = el => /^(inline|contents|ruby)$/.test(getComputedStyle(el).display);
    for (let count = 0; count < 300 && text.length < 1024; count++) {
      while (!node[sibling]) {
        node = node.parentElement;
        if (!node || !inline(node)) return text;
      }
      node = node[sibling];
      while (node.nodeType === Node.ELEMENT_NODE) {
        if (node.matches(privateFields + ",br,button,iframe")) return text;
        const style = getComputedStyle(node);
        if (style.display === "none" || style.visibility !== "visible" ||
            style.opacity === "0" || node.matches('[aria-hidden="true"]')) break;
        if (!inline(node)) return text;
        if (!node[child]) break;
        node = node[child];
      }
      if (node.nodeType === Node.TEXT_NODE)
        text = backwards ? node.data.slice(-1024) + text : text + node.data.slice(0,1024);
    }
    return text;
  }
  const pdfReader=location.href.split(/[?#]/)[0]===chrome.runtime.getURL("reader.html");
  function sentenceAt(node,index) {
    const entry=pdfReader && window.hoverPdfRanges?.get(node);
    if (entry) return clean(sentences.segment(entry.block.text).containing(entry.start+index)?.segment || node.data);
    const before = adjacent(node,true);
    const raw = before + node.data + adjacent(node,false);
    // Source line breaks in normal HTML render as spaces.
    const text = /^(normal|nowrap)$/.test(getComputedStyle(node.parentElement).whiteSpace)
      ? raw.replace(/[\r\n]/g," ") : raw;
    return clean(sentences.segment(text).containing(before.length + index).segment);
  }
  function find(x,y,shift) {
    let el = document.elementFromPoint(x,y);
    while (el?.shadowRoot) {
      const inner = el.shadowRoot.elementFromPoint?.(x,y);
      if (!inner || inner === el) break;
      el = inner;
    }
    if (!el || el.closest(privateFields) || el.isContentEditable) return;
    const selection = getSelection();
    if (!shift && selection?.rangeCount && !selection.isCollapsed &&
        [...selection.getRangeAt(0).getClientRects()].some(r => hit(r,x,y))) {
      if (selection.anchorNode?.parentElement?.closest(privateFields) ||
          selection.focusNode?.parentElement?.closest(privateFields)) return;
      return clean(selection.toString());
    }
    // Video overlays often have pointer-events:none.
    const direct = el.closest(captions);
    const videos = [...document.querySelectorAll("video")].filter(v => hit(v.getBoundingClientRect(),x,y));
    if (direct || videos.length || document.querySelector(captions)) {
      for (const node of document.querySelectorAll(captions)) {
        if (!hit(node.getBoundingClientRect(),x,y) || node.closest(privateFields) ||
            (node.checkVisibility && !node.checkVisibility({opacityProperty:true,visibilityProperty:true}))) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        if (![...range.getClientRects()].some(r => hit(r,x,y) && r.height < 130)) continue;
        const line = clean(node.innerText || "");
        if (line) return prefs.captions ? line : "";
      }
      if (direct) return prefs.captions ? clean(direct.innerText) : "";
      for (const video of videos) {
        const rect = video.getBoundingClientRect();
        if (!prefs.captions || y < rect.top + rect.height * .65) continue;
        for (const track of video.textTracks) {
          if (track.mode !== "showing" || !["captions","subtitles"].includes(track.kind)) continue;
          const line = clean(Array.from(track.activeCues || [], c => c.getCueAsHTML?.().textContent || c.text).join(" "));
          if (line) return line;
        }
      }
    }
    const pos = document.caretPositionFromPoint?.(x,y);
    const fallback = !pos && document.caretRangeFromPoint?.(x,y);
    const node = pos?.offsetNode || fallback?.startContainer;
    const offset = pos?.offset ?? fallback?.startOffset;
    if (node?.nodeType !== Node.TEXT_NODE || node.parentElement?.closest(privateFields)) return;
    const words = segmenter.segment(node.data);
    for (const i of [offset, offset-1]) {
      const word = words.containing(i);
      if (!word?.isWordLike || !/\p{L}/u.test(word.segment)) continue;
      const range = document.createRange();
      range.setStart(node,word.index);
      range.setEnd(node,word.index + word.segment.length);
      if ([...range.getClientRects()].some(r => hit(r,x,y)))
        {
          if (shift) return sentenceAt(node,word.index);
          const entry=pdfReader && window.hoverPdfRanges?.get(node);
          if(entry) return segmenter.segment(entry.block.text).containing(entry.start+word.index)?.segment || word.segment;
          return word.segment;
        }
    }
  }
  let saveButton, currentCard;
  function saveCard(e) {
    if (!e.isTrusted || !currentCard || saveButton.disabled) return;
    e.preventDefault();
    e.stopPropagation();
    const id=generation;
    saveButton.disabled=true;
    saveButton.textContent="Saving…";
    chrome.runtime.sendMessage({type:"library",op:"save",...currentCard},reply=>{
      const failed=chrome.runtime.lastError || !reply || reply.error;
      if (id!==generation) return;
      saveButton.textContent=failed ? "Save failed · Retry" : reply.status+" · "+reply.folder;
      saveButton.disabled=!failed;
    });
  }
  let instantKey;
  function hide() {
    instantKey=null;
    currentCard=null;
    clearTimeout(timer);
    generation++;
    host?.remove();
  }
  function show(x,y,text,result) {
    if (!host) {
      host = document.createElement("div");
      host.style.cssText = "all:initial!important;position:fixed!important;pointer-events:none!important;z-index:2147483647!important;display:block!important";
      const shadow = host.attachShadow({mode:"closed"});
      box = document.createElement("div");
      box.style.cssText = "box-sizing:border-box;width:max-content;max-width:min(360px,92vw);max-height:85vh;overflow:hidden;padding:11px 15px;border-radius:12px;background:#102e34;color:white;box-shadow:0 5px 25px #0004;font:500 17px/1.4 Segoe UI,sans-serif;overflow-wrap:anywhere;text-align:start";
      title = document.createElement("div");
      title.style.cssText = "color:#83e5c7;font:13px/1.4 Segoe UI,sans-serif;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
      output = document.createElement("div");
      title.dir = output.dir = "auto";
      saveButton=document.createElement("button");
      saveButton.style.cssText="pointer-events:auto;background:#b9f4dc;color:#113e38;border:0;border-radius:7px;font:600 13px Segoe UI,sans-serif;cursor:pointer;padding:6px 10px;margin-top:8px;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis";
      saveButton.onclick=saveCard;
      box.append(title,output,saveButton);
      shadow.append(box);
    }
    saveButton.hidden=!currentCard;
    saveButton.disabled=false;
    saveButton.textContent="+ Save card · F2";
    title.textContent = text;
    output.textContent = result;
    (document.fullscreenElement || document.documentElement).append(host);
    const {width,height} = box.getBoundingClientRect();
    host.style.setProperty("left",Math.max(4,Math.min(x-16,innerWidth-width-8))+"px","important");
    host.style.setProperty("top",Math.max(4,y>height+20 ? y-height-15 : Math.min(y+22,innerHeight-height-6))+"px","important");
  }
  async function lookup(id,{x,y,shift,ctrl},text=find(x,y,shift)) {
    if (!text) return;
    if (text.length > 500) return show(x,y,"500-character limit","Select a shorter phrase.");
    const ai=shift && ctrl;
    if (ai && !prefs.aiEnabled) return show(x,y,text,"Enable Gemini in Hover → AI Settings.");
    const provider=ai?"gemini":prefs.provider;
    show(x,y,text,ai?"Translating with Gemini…":"Translating…");
    let answer;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (!chrome.runtime?.id) break;
        answer = await new Promise(resolve => {
          chrome.runtime.sendMessage({text,target:prefs.target,provider,source:prefs.source}, response => {
            resolve(chrome.runtime.lastError ? null : response);
          });
        });
      } catch { break; }
      if (answer || attempt) break;
      await new Promise(resolve => setTimeout(resolve, 300));
      if (generation !== id) return;
    }
    if (generation !== id) return;
    if (answer?.result) currentCard={front:text,back:answer.result};
    const code = answer?.error;
    const service = ai ? "Gemini" : prefs.provider === "memory" ? "MyMemory" : "Google Translate";
    const message = {
      missing:"Enable Gemini in Hover → AI Settings.",
      invalid:"Check your key in AI Settings.",
      region:"Gemini is unavailable in this region.",
      ...(ai ? {400:"Check your Gemini key and project settings.",403:"Gemini access denied. Check AI Settings.",404:"Gemini model unavailable.",401:"Check your Gemini key in AI Settings."} : {}),
      pair:"Choose different source and target languages in Hover settings.",
      length:"MyMemory accepts up to 500 bytes. Select a shorter phrase.",
      access:ai?"Open AI Settings and click Test & save.":"Open Hover settings to allow access to the selected translator.",
      "429":service + " is limiting requests. Try again later.",
      network:"Cannot reach " + service + ". Check your connection and extension site access.",
      timeout:service + " timed out. Try again later.",
      format:"Unexpected response from " + service + ".",
      empty:service + " returned no translation."
    }[code];
    show(x,y,text,answer?.result || message || (code ? service + " error: " + code :
      "Hover disconnected. Reload this tab (Ctrl + R)."));
  }
  function refresh(e,delay) {
    point.shift = e.shiftKey;
    point.ctrl = e.ctrlKey;
    if (!prefs?.enabled || point.dragging || (prefs.alt && !e.altKey)) return hide();
    if (prefs.alt) {
      const text=find(point.x,point.y,point.shift);
      if (!text) return hide();
      const key=(point.shift && point.ctrl ? "ai:" : "regular:")+text;
      if (instantKey===key && host?.isConnected) return;
      hide();
      instantKey=key;
      return lookup(generation,point,text);
    }
    hide();
    timer = setTimeout(lookup,delay,generation,point);
  }
  function schedule(e) {
    if (!e.isTrusted) return;
    if (host && e.target===host) return;
    if (currentCard && point && !e.buttons && e.type==="mousemove") {
      const r=box.getBoundingClientRect();
      const y=e.clientY;
      if (e.clientX>=r.left-3 && e.clientX<=r.right+3 &&
          y>=Math.min(point.y,r.top)-2 && y<=Math.max(point.y,r.bottom)+2 &&
          (hit(r,e.clientX,y) || (Math.abs(e.clientX-point.x)<6+Math.abs(y-point.y)*2 && Math.abs(y-point.y)>0))) return;
    }
    if (e.type === "mousemove" && point && !e.buttons && point.shift === e.shiftKey && point.ctrl === e.ctrlKey &&
        Math.hypot(point.x-e.clientX,point.y-e.clientY) < 3) return;
    point = {x:e.clientX,y:e.clientY,dragging:!!e.buttons};
    refresh(e,Number(prefs?.delay));
  }
  chrome.storage.local.get(defaults, data => prefs = data);
  chrome.storage.onChanged.addListener((changes,area) => {
    if (area !== "local" || !prefs || !Object.keys(changes).some(k=>k in defaults)) return;
    hide();
    for (const k in changes) if (k in defaults) prefs[k] = changes[k].newValue ?? defaults[k];
  });
  for (const event of ["mousemove","mouseup"]) addEventListener(event,schedule,true);
  function reset() { point = null; hide(); }
  for (const event of ["scroll","resize","fullscreenchange"]) addEventListener(event,reset,true);
  addEventListener("mousedown",e=>{if(e.target!==host) reset();},true);
  if(pdfReader) addEventListener("hover-page-change",reset);
  addEventListener("blur",reset);
  document.addEventListener("mouseleave",reset);
  function modifier(e) {
    if (!e.isTrusted || e.repeat || !point) return;
    if (e.key==="F2" && e.type==="keydown" && !e.target.closest?.(privateFields) && !e.ctrlKey && !e.metaKey) return saveCard(e);
    if (e.type==="keydown" && e.ctrlKey && e.shiftKey && !["Control","Shift"].includes(e.key)) return reset();
    if (e.key === "Escape") return reset();
    if (e.key === "Alt" && prefs?.alt) {
      if (e.type==="keyup" || e.target.closest?.(privateFields) || e.metaKey) return hide();
      refresh(e,0);
      if (instantKey) e.preventDefault();
      return;
    }
    if (!["Shift","Control"].includes(e.key)) return;
    if (point.shift===e.shiftKey && (!e.shiftKey || point.ctrl===e.ctrlKey)) {
      point.ctrl=e.ctrlKey;
      return;
    }
    if (e.target.closest?.(privateFields) || e.metaKey) return reset();
    refresh(e,e.ctrlKey && e.shiftKey ? 260 : 120);
  }
  addEventListener("keydown",modifier,true);
  addEventListener("keyup",modifier,true);
})();


