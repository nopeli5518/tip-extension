(() => {
  'use strict';
  const api = globalThis.chrome;
  const KEY = 'tipBotSettingsV2';
  const defaults = {confirmTips:true,numberTipEnabled:true,maxTip:0,limit:0,rateLimit:0,random:{enabled:false,min:1,max:100},guessGame:{enabled:false,target:0},regexTip:{enabled:false,pattern:'',perMatch:1,rules:[]},buy:{enabled:false,limit:0,minPackage:-1,maxPackage:-1}};
  function integer(value, fallback, min=-1, strict=false) {
    if ((typeof value !== 'number' && typeof value !== 'string') || !/^-?\d+$/.test(String(value).trim()) || !Number.isSafeInteger(Number(value)) || Number(value)<min) {
      if (strict) throw new Error('Enter valid whole-number limits');
      return fallback;
    }
    return Number(value);
  }
  function normalize(raw, strict=false) {
    const s=raw || {}, r=s.random||{}, g=s.guessGame||{}, x=s.regexTip||{}, b=s.buy||{};
    const n=(v,d,min=-1)=>integer(v,d,min,strict);
    const out={confirmTips:s.confirmTips!==false,numberTipEnabled:s.numberTipEnabled!==false,
      maxTip:n(s.maxTip,0),limit:n(s.limit,0),rateLimit:n(s.rateLimit,0),
      random:{enabled:r.enabled===true,min:n(r.min,1,0),max:n(r.max,100,0)},
      guessGame:{enabled:g.enabled===true,target:n(g.target,0,0)},
      regexTip:{enabled:x.enabled===true,pattern:typeof x.pattern==='string'?x.pattern:'',perMatch:n(x.perMatch,1,0)},
      buy:{enabled:b.enabled===true,limit:n(b.limit,0),minPackage:n(b.minPackage,-1),maxPackage:n(b.maxPackage,-1)}};
    if(strict&&out.random.enabled&&(out.random.min<1||out.random.max<out.random.min))throw new Error('Check random tip range');
    const rows=Array.isArray(x.rules)?x.rules:(x.pattern?[{pattern:x.pattern,perMatch:x.perMatch,enabled:true}]:[]);
    out.regexTip.rules=rows.map((r,index)=>{const pattern=typeof r?.pattern==='string'?r.pattern:'', perMatch=integer(r?.perMatch,1,1,strict), enabled=r?.enabled===true, ignoreCase=r?.ignoreCase===true;let valid=false;try{valid=!!pattern&&!!new RegExp(pattern,ignoreCase?'i':'')}catch{};if(strict&&enabled&&!valid)throw new Error('Check regular expression '+(index+1));return {pattern,perMatch,enabled:enabled&&valid,ignoreCase}});
    // Legacy fields remain inert; the list is authoritative.
    out.regexTip.pattern='';out.regexTip.perMatch=1;
    return out;
  }
  const disk=s=>({...s,confirmTips:true}); // Automatic spending must be re-armed after reload.
  const post=(type,payload)=>window.postMessage({source:'tip-bot-ui',type,payload},'*');
  let current=null, pending=null, queue=Promise.resolve();
  // Compare JSON-compatible values structurally, ignoring object key order but preserving array order.
  function same(a,b){
    if(a===b)return true;
    if(a===null||b===null||typeof a!=='object'||typeof b!=='object')return false;
    if(Array.isArray(a)!==Array.isArray(b))return false;
    if(Array.isArray(a))return a.length===b.length&&a.every((v,i)=>same(v,b[i]));
    const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
  }
  async function write(s){const record=disk(s);pending=record;try{await api.storage.local.set({[KEY]:record});const result=await api.storage.local.get(KEY);if(!same(result[KEY],record))throw new Error('Settings could not be verified');current=record;return record}finally{pending=null}}
  async function load(){try{const result=await api.storage.local.get(KEY);if(result[KEY]){current=disk(normalize(result[KEY]));return current}let legacy;try{legacy=JSON.parse(localStorage.getItem('tipBotSettings')||'null')}catch{};const s=normalize(legacy||defaults);if(legacy){for(const k of ['maxTip','limit','rateLimit'])if(s[k]===-1)s[k]=0;if(s.buy.limit===-1)s.buy.limit=0;}return await write(s)}catch(e){throw e}}
  const ready=load(); ready.catch(()=>{});
  function hydrate(){ready.then(()=>post('settings:hydrate',current)).catch(e=>post('settings:error',String(e.message||e)))}
  window.addEventListener('message',e=>{if(e.source===window&&e.data?.source==='tip-bot-page'&&e.data.type==='settings:request')hydrate()});
  ready.then(hydrate).catch(hydrate);
  api.storage.onChanged.addListener((changes,area)=>{if(area!=='local'||!Object.hasOwn(changes,KEY))return;const next=changes[KEY].newValue;if(!next){current=disk(normalize(defaults));post('settings:hydrate',current);return}const s=disk(normalize(next));if(same(s,current)||same(s,pending))return;current=s;post('settings:hydrate',current)});
  globalThis.tipBotSettingsStore={normalize,save(raw){const s=normalize(raw,true);const job=queue.catch(()=>{}).then(async()=>{await ready; // Write and verify before applying to the active page.
    await write(s);post('settings:update',s);return s;});queue=job;return job;},hydrate};
})();
