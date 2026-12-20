(()=>{const f=document.querySelector(".src-search"),q=document.getElementById("src-q"),R=document.querySelector(".src-results"),I=document.querySelector(".src-idx");if(!f||!q||!R||!I)return;f.hidden=false;
const fold=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim(),H=JSON.parse(R.dataset.heads),C=JSON.parse(R.dataset.cov||"{}"),all=[...I.querySelectorAll("li[data-k]")],seen=new Set(),items=all.filter(li=>{const k=li.dataset.kind+li.dataset.n;if(seen.has(k))return false;seen.add(k);return true;});
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;};
f.addEventListener("submit",e=>e.preventDefault());
const run=()=>{const v=fold(q.value);R.replaceChildren();if(v.length<2){R.hidden=true;I.hidden=false;return;}
const hit=items.filter(li=>li.dataset.k.split(/[^a-z0-9]+/).some(w=>w.startsWith(v))||li.dataset.k.startsWith(v));R.hidden=false;I.hidden=true;
const p=el("p");const one=hit.length===1||(document.documentElement.lang==="fr"&&hit.length===0);p.innerHTML=(one?R.dataset.one:R.dataset.many).replace("{n}",()=>hit.length).replace("{q}",()=>q.value.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]));R.append(p);
for(const kind of ["country","theme","regional","international"]){const hs=hit.filter(li=>li.dataset.kind===kind);if(!hs.length)continue;R.append(el("h2",null,H[kind]));const ul=el("ul","src-tiles");
for(const li of hs){const it=el("li"),t=li.dataset.href?el("a","src-tile"):el("div","src-tile off");if(li.dataset.href)t.href=li.dataset.href;t.append(el("b",null,li.dataset.n));const s=el("span",null,li.dataset.say||R.dataset.none);
if(!li.dataset.href&&R.dataset.askHref){s.append(" · ");const a=el("a",null,R.dataset.ask);a.href=R.dataset.askHref;s.append(a);}t.append(s);if(C[li.dataset.c])t.append(el("span","src-cov",C[li.dataset.c]));it.append(t);ul.append(it);}R.append(ul);}};
q.addEventListener("input",run);if(q.value)run();})();