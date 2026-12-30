(() => {
  if(window!==top || location.origin!=="https://quizlet.com") return;
  const send=(done,callback)=>chrome.runtime.sendMessage({type:"quizlet-preview",done},data=>{
    if(!chrome.runtime.lastError) callback?.(data);
  });
  send(false,transfer=>{
    if(!transfer) return;
    const visible=el=>el.getClientRects().length && getComputedStyle(el).visibility!=="hidden";
    let opened=false, started=Date.now();
    const interval=setInterval(()=>{
      if(Date.now()>transfer.expires || Date.now()-started>45000) return clearInterval(interval);
      if(!/^\/(create-set|\d+\/autosaved|create)(\/|$)/.test(location.pathname)) return;
      const inputs=[...document.querySelectorAll("textarea")].filter(visible);
      const field=inputs.find(el=>/word 1|definition 1|термин 1|слово 1/i.test(el.placeholder)) ||
        (document.body.innerText.match(/Between Term and Definition|Между термином и определением/i) &&
          inputs.find(el=>el.closest('[role="dialog"]') || inputs.length===1));
      if(field) {
        clearInterval(interval);
        send(true);
        if(field.value.trim() || field.disabled || field.readOnly) return;
        field.focus();
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(field,transfer.text);
        field.dispatchEvent(new Event("input",{bubbles:true}));
        field.dispatchEvent(new Event("change",{bubbles:true}));
        return;
      }
      if(opened || document.querySelector('[role="dialog"]') ||
        !/Create a new flashcard set|Создать модуль|Создание модуля|Add a card|Добавить карточку/i.test(document.body.innerText)) return;
      const button=[...document.querySelectorAll('button,[role="button"],a')].find(el=>
        visible(el) && !el.disabled && /^\+?\s*(Import|Импорт|Импортировать)$/i.test(el.innerText.trim()));
      if(button) {opened=true;button.click()}
    },350);
  });
})();
