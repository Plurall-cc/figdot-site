(()=>{const d=document,q=(s,r=d)=>r.querySelector(s),qa=(s,r=d)=>[...r.querySelectorAll(s)];d.documentElement.classList.add("js");
const tabs=qa('[role="tab"]'),pick=(b,f)=>{tabs.forEach(x=>{const on=x===b;x.setAttribute("aria-selected",on);x.tabIndex=on?0:-1;d.getElementById(x.getAttribute("aria-controls")).hidden=!on;});if(f)b.focus();};
qa(".h-panel").forEach(p=>{p.setAttribute("role","tabpanel");p.setAttribute("aria-labelledby",p.dataset.labelledby);p.tabIndex=0;});
tabs.forEach((b,i)=>{b.addEventListener("click",()=>pick(b));b.addEventListener("keydown",e=>{const k={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[e.key];if(k!==undefined){e.preventDefault();pick(tabs[(k+tabs.length)%tabs.length],1);}});});if(tabs[0])pick(tabs[0]);
qa("[data-switch]").forEach(w=>{const b=q("[data-cycle]",w),f=q("iframe",w),n=q("[data-charter-name]",w),l=JSON.parse(b.dataset.frames);if(l.length<2)return;let i=0;b.hidden=false;const to=k=>{i=(k+l.length)%l.length;f.src=l[i].s;n.textContent=l[i].n;};b.addEventListener("click",()=>to(i+1));
const hash=()=>{const k=l.findIndex(x=>x.a&&"#"+x.a===location.hash);if(k>=0&&k!==i)to(k);};addEventListener("hashchange",hash);hash();});
const film=q("#watch"),steps=film?qa("[data-step]",film):[],ctl=film&&q("[data-controls]",film),open=q("[data-watch]");let at=0,timer=null;
const still=matchMedia("(prefers-reduced-motion: reduce)").matches,play=film&&q("[data-play]",film);
const show=n=>{at=(n+steps.length)%steps.length;steps.forEach((s,k)=>s.hidden=k!==at);};
const stop=()=>{clearInterval(timer);timer=null;if(play)play.textContent=play.dataset.playLabel;};
const go=()=>{stop();timer=setInterval(()=>show(at+1),4000);play.textContent=play.dataset.pauseLabel;};
if(film&&open){film.hidden=true;ctl.hidden=false;open.addEventListener("click",e=>{e.preventDefault();film.hidden=false;show(0);q("h2",film).focus();if(still)stop();else go();});
q("[data-prev]",film).addEventListener("click",()=>{stop();show(at-1);});q("[data-next]",film).addEventListener("click",()=>{stop();show(at+1);});play.addEventListener("click",()=>timer?stop():go());
q("[data-back]",film).addEventListener("click",()=>{stop();film.hidden=true;open.focus();});film.addEventListener("keydown",e=>{if(e.key==="Escape")q("[data-back]",film).click();});}
const parts=q("[data-parts]"),code=q("[data-code]"),copy=q("[data-copy]");if(parts&&code){parts.hidden=false;const base=code.textContent,src=code.dataset.src,all=qa("input",parts);
const upd=()=>{const on=all.filter(x=>x.checked).map(x=>x.value);code.textContent=base.replace(src,on.length===all.length?src:src+"?parts="+on.concat(code.dataset.keep.split(",")).join(","));};all.forEach(x=>x.addEventListener("change",upd));}
if(copy&&code&&navigator.clipboard){copy.hidden=false;copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(code.textContent);}catch{return;}const l=copy.textContent;copy.textContent=copy.dataset.done;setTimeout(()=>copy.textContent=l,1500);});}})();