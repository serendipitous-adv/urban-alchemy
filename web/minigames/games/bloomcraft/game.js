window.UA_MINIGAME.register({mount(root,api){
const designs=[
["garden","English Garden","Layered roses, sweet peas and garden foliage","rose"],
["wildflower","Wildflower Gathering","Daisies, cosmos, poppies and meadow stems","daisy"],
["peony","Peony Reverie","Full peonies, ranunculus and graceful leaves","peony"],
["tulip","Tulip Season","Parrot tulips, iris and spring foliage","tulip"],
["orchard","Orchard Blossom","Apple blossoms, buds and flowering branches","blossom"]
];
const colors=[["Poppy","#d9574f"],["Coral","#e78372"],["Blush","#e9a5ad"],["Peony","#cf7898"],["Peach","#efa77f"],["Apricot","#e6a45c"],["Butter","#f0d77e"],["Lilac","#b39acb"],["Iris","#777ab7"],["Periwinkle","#8ca9d1"],["Sky","#8bb9c8"],["Sage","#a8b78b"],["Fern","#718d69"],["Moss","#65785a"],["Ivory","#f2e8d5"],["Berry","#914e70"],["Ink","#414b58"],["Copper","#b87854"]];
const papers=[["Paper","#fbf8f1"],["Warm cream","#f3ead9"],["Blush","#f3e1df"],["Sage","#e7eee3"],["Blue mist","#e5edf1"],["Lavender","#eee8f3"],["Night garden","#26313b"]];
let state=api.getState();if(!state||!Array.isArray(state.works))state={works:[]};
let active="",chosen=0,history=[];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const work=id=>state.works.find(w=>w.id===id);
const fresh=d=>({id:d[0],bouquet:d[0],title:d[1],fills:{},paper:"#fbf8f1"});
const save=()=>api.setState(state);
function path(w,id,d,transform){return '<path data-region="'+id+'" d="'+d+'" transform="'+(transform||"")+'" fill="'+(w.fills[id]||"transparent")+'" stroke="#343a39" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"/>'}
function ellipse(w,id,x,y,rx,ry){return '<ellipse data-region="'+id+'" cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+(w.fills[id]||"transparent")+'" stroke="#343a39" stroke-width="2.8"/>'}
function flower(w,type,x,y,sc,key){
 const cfg={
  peony:{n:18,outer:"M0 8C-18-1-38-25-35-52C-32-78-13-88-4-62C0-91 22-96 32-69C44-38 23-8 0 8Z",inner:12},
  rose:{n:15,outer:"M0 8C-23-4-39-26-34-49C-30-72-12-82-4-57C-2-79 20-88 31-65C45-36 22-7 0 8Z",inner:10},
  daisy:{n:20,outer:"M0 8C-14-5-22-31-17-55C-12-76-2-78 2-56C8-78 20-76 24-54C29-27 13-5 0 8Z",inner:0},
  cosmos:{n:9,outer:"M0 8C-22-3-34-30-26-55C-19-75-5-72 0-48C5-72 20-75 27-54C35-28 19-2 0 8Z",inner:0},
  poppy:{n:8,outer:"M0 9C-28 1-44-23-36-49C-29-72-8-75 0-49C9-76 30-71 38-48C47-22 25 2 0 9Z",inner:0},
  tulip:{n:6,outer:"M0 10C-28-7-42-38-31-78C-24-105-8-96 0-69C8-100 27-108 35-77C47-38 28-6 0 10Z",inner:0},
  blossom:{n:5,outer:"M0 3C-20-12-31-35-19-49C-8-62-1-47 0-38C5-56 19-60 26-43C35-22 16-5 0 3Z",inner:0}
 };
 const c=cfg[type]||cfg.rose;let s='<g transform="translate('+x+' '+y+') scale('+sc+')">';
 for(let i=0;i<c.n;i++){
  const rot=i*360/c.n,sz=(i%2===0?1:.91);
  s+=path(w,key+'-petal-'+i,c.outer,'rotate('+rot+') scale('+sz+')');
  s+='<path d="M0 1Q-5 -19 -2 -39" transform="rotate('+rot+') scale('+sz+')" fill="none" stroke="#555b52" stroke-width="1.25" stroke-linecap="round" opacity=".78"/>';
  if(type==='peony'||type==='rose'){
   s+='<path d="M-4 -20Q-13 -31 -12 -43M-1 -25Q10 -37 12 -49" transform="rotate('+rot+') scale('+sz+')" fill="none" stroke="#73776b" stroke-width="1" opacity=".62"/>';
  }
 }
 if(c.inner){
  for(let i=0;i<c.inner;i++){
   const a=i*360/c.inner;
   s+=path(w,key+'-inner-'+i,"M0 5C-15-4-20-22-9-34C2-44 17-22 0 5Z","rotate("+a+") scale(.57)");
   s+='<path d="M0 0Q-4 -14 -3 -27" transform="rotate('+a+') scale(.57)" fill="none" stroke="#62675d" stroke-width="1.1"/>';
  }
 }
 if(type==='daisy'||type==='cosmos'||type==='poppy'||type==='blossom'){
  s+=ellipse(w,key+'-heart',0,0,type==='blossom'?9:16,type==='blossom'?9:16);
  for(let i=0;i<24;i++){
   const a=i*Math.PI*2/24, r=type==='blossom'?5:10;
   s+='<circle cx="'+(Math.cos(a)*r).toFixed(2)+'" cy="'+(Math.sin(a)*r).toFixed(2)+'" r="1.7" fill="none" stroke="#555b52" stroke-width="1"/>';
  }
 } else {
  s+=ellipse(w,key+'-heart',0,0,13,13);
  s+='<path d="M-9 0Q0-15 9 0Q0 15-9 0Z" fill="none" stroke="#555b52" stroke-width="1.2"/>';
 }
 return s+'</g>';
}
function leaf(w,id,x,y,rot,scale){return path(w,id,"M0 0C-24-38-70-52-104-28C-78 11-31 25 0 0Z","translate("+x+" "+y+") rotate("+rot+") scale("+scale+")")+path(w,id+"-vein","M-99-27Q-47-18 0 0Z","translate("+x+" "+y+") rotate("+rot+") scale("+scale+")")}
function artwork(w){
 const d=designs.find(x=>x[0]===w.bouquet)||designs[0],type=d[3],bg=w.paper||"#fbf8f1";let s='<svg class="bouquet-svg" viewBox="0 0 900 1120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(d[1])+' coloring page"><rect width="900" height="1120" fill="'+bg+'"/>';
 s+='<g fill="none" stroke="#343a39" stroke-width="4" stroke-linecap="round"><path d="M450 930Q390 700 245 365M450 930Q465 650 455 285M450 930Q525 680 665 370M450 930Q370 700 345 520M450 930Q520 700 565 525M450 930Q250 650 170 505M450 930Q650 660 755 505M450 930Q410 680 280 210M450 930Q520 680 610 195"/></g>';
 [[310,700,-28,1.05],[365,795,25,.9],[540,740,-18,1.1],[600,820,24,.95],[250,610,-35,.8],[650,610,30,.85],[390,600,155,.8],[515,600,25,.82],[325,455,-35,.68],[585,455,35,.68],[220,780,-25,.85],[680,780,25,.85]].forEach((a,i)=>s+=leaf(w,"leaf-"+i,a[0],a[1],a[2],a[3]));
 const flowers=type==="rose"?[["rose",245,365,1.05],["rose",450,285,1.18],["rose",645,390,.98],["rose",350,520,.82],["rose",555,535,.88]]:type==="daisy"?[["daisy",230,350,1.02],["cosmos",450,285,1.08],["poppy",655,365,.98],["daisy",345,520,.82],["cosmos",560,525,.88]]:type==="peony"?[["peony",245,360,1.02],["peony",465,290,1.12],["peony",665,380,.98],["peony",350,530,.82],["peony",565,535,.86]]:type==="tulip"?[["tulip",245,360,1.02],["tulip",455,290,1.12],["tulip",665,370,.98],["tulip",345,520,.84],["tulip",565,515,.88]]:[["blossom",240,355,1],["blossom",455,280,1.1],["blossom",665,370,.98],["blossom",345,520,.82],["blossom",565,525,.86]];
 flowers.forEach((f,i)=>s+=flower(w,f[0],f[1],f[2],f[3],"bloom-"+i));
 [["bud",170,505,.62],["bud",735,520,.66]].forEach((f,i)=>{s+=flower(w,"blossom",f[1],f[2],f[3],"bud-"+i)});
s+=path(w,"wrapper","M225 760Q450 820 675 760L570 1035Q450 1080 330 1035Z");
 for(let i=0;i<7;i++){let x=250+i*67;s+=path(w,"wrap-fold-"+i,"M"+x+" 775L"+(450+(x-450)*.28)+" 1010L"+(468+(x-450)*.28)+" 1010L"+(x+18)+" 775Z")}
 s+=path(w,"wrapper-left","M225 760L330 1035L450 1045L350 805Z")+path(w,"wrapper-right","M675 760L570 1035L450 1045L550 805Z");
 s+='<g fill="none" stroke="#343a39" stroke-width="2.5"><path d="M280 790Q450 855 620 790M330 900Q450 955 570 900M355 990Q450 1020 545 990"/></g>';
 s+=path(w,"ribbon-left","M420 900Q350 850 320 900Q350 965 435 930Z")+path(w,"ribbon-right","M480 900Q550 850 580 900Q550 965 465 930Z")+ellipse(w,"ribbon-knot",450,910,23,20);
 s+='<text x="450" y="1080" text-anchor="middle" fill="#343a39" font-family="Georgia,serif" font-size="18" letter-spacing="5">'+esc(d[1].toUpperCase())+'</text></svg>';return s;
}
function gallery(){
 active="";root.innerHTML='<div class="library"><header><div><span class="eyebrow">THE BOTANICAL COLORING STUDIO</span><h1>Bloomcraft</h1><p>A little color, a little calm.</p></div><span class="flower-mark">✿</span></header><div class="library-label"><span>THE BOUQUET COLLECTION</span><span>5 READY-TO-COLOR PAGES</span></div><section class="bouquet-grid">'+designs.map(d=>{let w=work(d[0])||fresh(d);return '<button class="bouquet-card" data-open="'+d[0]+'"><span class="thumb">'+artwork(w)+'</span><span class="card-copy"><strong>'+d[1]+'</strong><small>'+d[2]+'</small><em>OPEN COLORING PAGE ↗</em></span></button>'}).join("")+'</section><footer>Choose a bouquet. Pick a color. Make it yours.</footer></div>';
}
function open(id){
 let w=work(id);if(!w){w=fresh(designs.find(d=>d[0]===id)||designs[0]);state.works.push(w)}
 active=id;chosen=0;history=[];
 function render(){
  let b=designs.find(d=>d[0]===id)||designs[0],count=Object.keys(w.fills).length;
  root.innerHTML='<div class="coloring"><header class="toolbar"><button data-back>‹ COLLECTION</button><div class="work-title"><strong>'+b[1]+'</strong><small>'+b[2]+'</small></div><button data-undo '+(history.length?"":"disabled")+'>↶</button><button data-reset>RESET</button></header><main class="canvas-wrap"><div class="canvas">'+artwork(w)+'</div></main><div class="palette-panel"><div class="palette-top"><span>YOUR PALETTE</span><span class="progress-count">'+count+' AREAS COLORED</span><label class="background-choice">PAPER <select data-paper>'+papers.map(p=>'<option value="'+p[1]+'" '+(w.paper===p[1]?"selected":"")+'>'+p[0]+'</option>').join("")+'</select></label></div><div class="swatches">'+colors.map((c,i)=>'<button data-color="'+i+'" class="'+(i===chosen?"selected":"")+'" style="--swatch:'+c[1]+'" title="'+c[0]+'"><i></i><span>'+c[0]+'</span></button>').join("")+'</div><div class="instruction">TAP ANY ENCLOSED SHAPE TO FILL IT</div></div></div>';
  root.querySelectorAll("[data-region]").forEach(el=>el.addEventListener("click",()=>{history.push({...w.fills});let id=el.dataset.region;w.fills[id]=colors[chosen][1];save();el.setAttribute("fill",w.fills[id]);root.querySelector(".progress-count").textContent=Object.keys(w.fills).length+" AREAS COLORED";root.querySelector("[data-undo]").disabled=false}));
  root.querySelectorAll("[data-color]").forEach(el=>el.addEventListener("click",()=>{chosen=Number(el.dataset.color);root.querySelectorAll("[data-color]").forEach(x=>x.classList.toggle("selected",x===el))}));
  root.querySelector("[data-paper]").addEventListener("change",e=>{w.paper=e.target.value;save();render()});
  root.querySelector("[data-back]").addEventListener("click",()=>{save();gallery()});
  root.querySelector("[data-reset]").addEventListener("click",()=>{history.push({...w.fills});w.fills={};save();render()});
  root.querySelector("[data-undo]").addEventListener("click",()=>{if(history.length){w.fills=history.pop();save();render()}});
 }
 render();save();
}
const css=document.createElement("style");css.textContent='*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#17211e;color:#f5f0e7;font-family:system-ui,sans-serif}#ua-game-root{height:100dvh;overflow:hidden}button,select{font:inherit;cursor:pointer;color:inherit}.library{height:100%;overflow:auto;padding:clamp(16px,4vw,38px);background:radial-gradient(ellipse at 78% 0%,#425449,#202d28 50%,#17211e 100%)}.library header{max-width:1120px;margin:0 auto 26px;display:flex;align-items:center;justify-content:space-between}.eyebrow,.library-label,footer,.palette-top,.instruction{font:9px ui-monospace,monospace;letter-spacing:1.8px;color:#d0b98e}.library h1{font:500 clamp(38px,7vw,62px) Georgia,serif;margin:7px 0 4px}.library header p{margin:0;color:#c4c9bd;font:italic 15px Georgia,serif}.flower-mark{font-size:48px;color:#dfc89e}.library-label{max-width:1120px;margin:0 auto 14px;padding-bottom:11px;border-bottom:1px solid #687568;display:flex;justify-content:space-between}.bouquet-grid{max-width:1120px;margin:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.bouquet-card{padding:0;overflow:hidden;text-align:left;background:#f8f4eb;color:#28342e;border:1px solid #d5c9b1;box-shadow:0 7px 22px #0003;display:flex;flex-direction:column}.thumb{height:clamp(220px,30vw,340px);display:block;background:#fbf8f1;overflow:hidden}.thumb svg{width:100%;height:100%;display:block}.card-copy{padding:13px 15px 15px;display:flex;flex-direction:column;gap:6px}.card-copy strong{font:500 19px Georgia,serif}.card-copy small{min-height:30px;color:#657168;font:12px Georgia,serif}.card-copy em{font:8px ui-monospace,monospace;letter-spacing:1px;color:#8c7047;font-style:normal;margin-top:5px}.library footer{max-width:1120px;margin:24px auto 0;padding:14px 0;border-top:1px solid #687568}.coloring{height:100%;display:flex;flex-direction:column;background:#1c2924}.toolbar{flex:none;display:flex;align-items:center;gap:9px;padding:9px 12px;background:#24352e;border-bottom:1px solid #657465}.toolbar button{padding:8px 10px;border:1px solid #788273;background:#304238;font:9px ui-monospace,monospace;white-space:nowrap}.toolbar button:disabled{opacity:.35}.work-title{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.work-title strong{font:500 16px Georgia,serif}.work-title small{font-size:9px;color:#c3c9bb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.canvas-wrap{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:7px;overflow:hidden;background:#1b2823}.canvas{height:100%;width:min(100%,calc((100dvh - 195px)*.8));max-width:700px;display:flex;align-items:center;justify-content:center;background:#fbf8f1;border:1px solid #a99b7d;box-shadow:0 8px 24px #0005;overflow:hidden}.bouquet-svg{width:100%;height:100%;object-fit:contain;display:block}.bouquet-svg [data-region]{cursor:pointer;transition:fill .12s}.bouquet-svg [data-region]:hover{stroke:#a27642;stroke-width:5}.palette-panel{flex:none;padding:9px 13px max(9px,env(safe-area-inset-bottom));background:#24352e;border-top:1px solid #657465}.palette-top{display:flex;align-items:center;gap:10px;margin-bottom:8px}.progress-count{color:#eee4d0}.background-choice{margin-left:auto;display:flex;align-items:center;gap:5px;white-space:nowrap}.background-choice select{background:#31453a;border:1px solid #728174;padding:5px 7px;font-size:9px}.swatches{display:flex;gap:7px;overflow-x:auto;padding:2px 0 7px;scrollbar-width:thin}.swatches button{flex:none;display:flex;align-items:center;gap:5px;padding:4px 7px;border:1px solid #6c7b6d;border-radius:18px;background:#314238;font-size:9px}.swatches button i{width:19px;height:19px;border-radius:50%;background:var(--swatch);border:1px solid #eee8d8;display:block}.swatches button.selected{outline:2px solid #e4ca91;outline-offset:1px;background:#52634f}.instruction{text-align:center;font-size:8px;color:#b9c2b3;padding-top:3px}@media(max-width:720px){.library{padding:15px 12px}.bouquet-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.thumb{height:clamp(185px,52vw,270px)}.card-copy{padding:10px}.card-copy strong{font-size:16px}.card-copy small{font-size:11px}.library-label{font-size:8px}.toolbar{gap:6px;padding:7px}.toolbar button{padding:7px 8px;font-size:8px}.canvas{width:min(100%,calc((100dvh - 185px)*.8))}.palette-panel{padding-left:8px;padding-right:8px}.swatches button span{display:none}.swatches button{padding:4px}.swatches button i{width:22px;height:22px}.palette-top{font-size:8px;gap:6px}.background-choice select{max-width:92px}.instruction{font-size:7px}}@media(max-height:680px){.toolbar{padding:5px}.canvas{width:min(100%,calc((100dvh - 165px)*.8))}.palette-panel{padding-top:5px}.swatches{padding-bottom:3px}.swatches button i{width:17px;height:17px}}';
root.appendChild(css);
root.addEventListener("click",e=>{const t=e.target.closest("[data-open]");if(t)open(t.dataset.open)});
designs.forEach(d=>{if(!work(d[0]))state.works.push(fresh(d))});save()
api.emit("game_started",{game:"bloomcraft",version:4});gallery();
}});