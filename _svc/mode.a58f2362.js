// FigDot: the reader's mode (day, night, or the system's), kept by the browser and set before the first paint.
(()=>{const d=document.documentElement,K="figdot-mode";let m=null;try{m=localStorage.getItem(K)}catch{}
if(m==="day"||m==="night")d.dataset.mode=m;d.dataset.js="";
const sync=()=>{const now=d.dataset.mode||"auto";for(const b of document.querySelectorAll("[data-set-mode]"))b.setAttribute("aria-pressed",String(b.dataset.setMode===now));};
document.addEventListener("click",e=>{const b=e.target.closest("[data-set-mode]");if(!b)return;const v=b.dataset.setMode;
if(v==="day"||v==="night"){d.dataset.mode=v;try{localStorage.setItem(K,v)}catch{}}else{delete d.dataset.mode;try{localStorage.removeItem(K)}catch{}}sync();});
document.addEventListener("DOMContentLoaded",sync);})();
