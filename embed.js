// FigDot: resize every <iframe data-figdot> to the height its page announces.
// data-mode="day|night|auto" and data-transparent on the iframe choose its mode and its background (data-transparent alone: day); from the host page's own day/night
// switch, FigDot.mode("night") (or "day", "auto"; { transparent: true|false } to change that too) changes every figure of the page.
// The mode written on a frame is given to a fresh copy of it, with its address: a frame still loading would keep its first address
// in Firefox, and show by day.
(()=>{const M=["day","night","auto"],all=r=>[...(r||document).querySelectorAll("iframe[data-figdot]")];
const set=(f,m,t,first)=>{if(!M.includes(m))return;const u=new URL(f.getAttribute("src"),location.href);u.hash=t?(m==="day"?"transparent":m+"-transparent"):m;
f.style.colorScheme=m==="night"?"dark":m==="auto"?"light dark":"light";if(f.src===u.href)return;
if(first){const g=f.cloneNode();g.src=u.href;f.replaceWith(g);}else f.src=u.href;};
for(const f of all()){const t=f.hasAttribute("data-transparent")&&f.dataset.transparent!=="false";if(f.dataset.mode||t)set(f,f.dataset.mode||"day",t,1);}
window.FigDot={mode(m,o,r){for(const f of all(r))set(f,m,o&&typeof o.transparent==="boolean"?o.transparent:/transparent$/.test(new URL(f.src,location.href).hash));}};
addEventListener("message",e=>{const d=e.data;if(!d||d.figdot!=="height"||!(d.height>0))return;
for(const f of all())if(f.contentWindow===e.source)f.style.height=Math.ceil(d.height)+"px";});})();
