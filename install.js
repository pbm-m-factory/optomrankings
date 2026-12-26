(()=>{
  if(location.protocol!=='https:'&&location.hostname!=='localhost')return;
  const home=document.currentScript.ownerDocument.querySelector('script[src*="app.js"]');
  const standalone=matchMedia('(display-mode: standalone)');
  const installed=()=>standalone.matches||navigator.standalone===true;
  const pref='optomrankings-install-hidden';
  let pending,hide=false,seenInstall=false;
  try{hide=localStorage.getItem(pref)==='yes'}catch{}
  const el=id=>document.getElementById(id);
  function update(){
    if(!el('installApp'))return;
    el('installApp').hidden=hide||installed()||seenInstall;
    el('installHelp').hidden=installed()||seenInstall;
    el('nativeInstall').hidden=!pending;
    el('hideInstall').textContent=hide?'Show installation button again':'Hide installation button on this device';
  }
  function save(value){
    hide=value;
    try{localStorage.setItem(pref,value?'yes':'no')}catch{}
    update();
  }
  if(home){
    window.addEventListener('beforeinstallprompt',event=>{
      event.preventDefault();pending=event;update();
    });
  }
  window.addEventListener('appinstalled',()=>{
    pending=null;seenInstall=true;save(true);el('installDialog')?.close();
  });
  if(installed())save(true);
  standalone.addEventListener?.('change',update);
  document.addEventListener('DOMContentLoaded',()=>{
    if(!el('installApp'))return;
    const chooser=el('device'),dialog=el('installDialog'),status=el('installStatus');
    const ua=navigator.userAgent;
    const apple=/iPhone|iPad|iPod/.test(ua)||(/Mac/.test(ua)&&navigator.maxTouchPoints>1);
    chooser.value=apple?'ios':/Android/.test(ua)?'android':/Edg\//.test(ua)?'edge':/Mac/.test(ua)&&/Safari/.test(ua)&&!/Chrome/.test(ua)?'mac':'chrome';
    const share='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 9H4V22H20V9H16M12 15V2M7 7L12 2L17 7"/></svg>';
    const add='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 7V17M7 12H17"/></svg>';
    const steps={
      ios:['Open this site in <b>Safari</b>. Tap '+share+' <b>Share</b>, under <b>More (…)</b> if needed.',
        'Scroll down and choose '+add+' <b>Add to Home Screen</b>. If missing, use <b>Edit Actions</b> to add it.',
        'Turn on <b>Open as Web App</b> if offered, then tap <b>Add</b>.'],
      android:['Open this site in <b>Chrome</b> and tap <b>⋮</b>.','Choose <b>Add to Home screen</b> or <b>Install app</b>.','Choose <b>Install</b> and confirm.'],
      mac:['Open this site in <b>Safari</b> on macOS Sonoma or later.','Choose <b>File → Add to Dock</b>.','Choose <b>Add</b> to keep the eye icon in your Dock.'],
      edge:['Open this site in <b>Microsoft Edge</b>.','Select the app icon in the address bar or open <b>… → Apps</b>.','Choose the installation option and confirm.'],
      chrome:['Open this site in <b>Chrome</b>.','Choose <b>⋮ → Cast, save and share → Install page as app</b>, or use the install icon in the address bar.','Confirm <b>Install</b>.']
    };
    function guide(){
      el('steps').innerHTML=steps[chooser.value].map(s=>'<li>'+s+'</li>').join('');
      status.textContent='Already installed? Look for OptomRankings on your device. You can reopen these instructions from the footer.';
    }
    chooser.onchange=guide;
    el('installApp').onclick=el('installHelp').onclick=()=>{guide();update();dialog.showModal()};
    el('hideInstall').onclick=()=>{save(!hide);dialog.close();el('installHelp').focus({preventScroll:true})};
    el('nativeInstall').onclick=async()=>{
      const event=pending;if(!event)return;
      pending=null;update();
      try{
        await event.prompt();
        if((await event.userChoice).outcome==='accepted'){save(true);dialog.close()}
      }catch{status.textContent='Use the steps above to finish installing.'}
    };
    update();
    const note=el('offlineNote');
    function network(){
      if(!navigator.onLine){
        note.hidden=false;note.textContent='Offline · Showing a saved copy. Check the ranking date above.';
      }else if(!note.hidden){
        note.innerHTML='Back online · <a href="./">Refresh rankings</a>';
      }
    }
    network();window.addEventListener('offline',network);window.addEventListener('online',network);
    navigator.serviceWorker?.addEventListener('message',e=>{
      if(e.data==='saved-copy'){
        note.hidden=false;note.textContent='Showing a saved copy. Check the date above and refresh when connected.';
      }
    });
  });
  if('serviceWorker' in navigator)window.addEventListener('load',()=>{
    navigator.serviceWorker.register('./worker.js',{scope:'./',updateViaCache:'none'}).catch(e=>console.warn(e.message));
  });
})();
