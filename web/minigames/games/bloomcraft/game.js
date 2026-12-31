window.UA_MINIGAME.register({mount(root,api){
const books=[
 {id:"garden",name:"English Garden",sub:"Old roses, sweet peas and a secret garden",kind:"rose"},
 {id:"wildflower",name:"Wildflower Gathering",sub:"A meadow overflowing with summer blooms",kind:"wild"},
 {id:"peony",name:"Peony Reverie",sub:"Ruffled petals, ranunculus and garden leaves",kind:"peony"},
 {id:"tulip",name:"Tulip Season",sub:"Parrot tulips, iris and spring branches",kind:"tulip"},
 {id:"orchard",name:"Orchard Blossom",sub:"Apple blossom, buds and flowering boughs",kind:"blossom"},
 {id:"woodland",name:"Woodland Posy",sub:"Fern fronds, woodland flowers and mushrooms",kind:"wood"},
 {id:"cottage",name:"Cottage Harvest",sub:"Dahlias, cosmos and late-season foliage",kind:"dahlia"}
];
const palette=[["Poppy","#c94f48"],["Rose","#d87991"],["Petal","#efb4bd"],["Peach","#e99a75"],["Apricot","#d98752"],["Marigold","#d6a83f"],["Butter","#ead58a"],["Lavender","#a994c6"],["Iris","#7775ad"],["Bluebell","#789bbd"],["Sea glass","#83b6ad"],["Sage","#a5b18a"],["Fern","#718b67"],["Olive","#69744d"],["Berry","#92516f"],["Ivory","#eee4d0"],["Ink","#46505a"],["Copper","#b77956"]];
const papers=[["Ivory","#faf6ec"],["Parchment","#f0e5d1"],["Rosewater","#f2e2e0"],["Sage","#e5ebdf"],["Mist","#e5edf0"],["Lilac","#eee7f2"],["Night","#25313a"]];
let state=api.getState();if(!state||!Array.isArray(state.works))state={works:[]};
let chosen=0,undoStack=[];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const get=id=>state.works.find(w=>w.id===id);
const fresh=b=>({id:b.id,bouquet:b.id,title:b.name,fills:{},paper:papers[0][1],updated:Date.now()});
const save=()=>api.setState(state);
const outline="#303936";
function region(w,id,d,tr="",sw=2.35){return '<path data-region="'+id+'" d="'+d+'" transform="'+tr+'" fill="'+(w.fills[id]||"transparent")+'" stroke="'+outline+'" stroke-width="'+sw+'" stroke-linejoin="round" stroke-linecap="round"/>'}
function ellipse(w,id,x,y,rx,ry){return '<ellipse data-region="'+id+'" cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+(w.fills[id]||"transparent")+'" stroke="'+outline+'" stroke-width="2.2"/>'}
function detail(d,tr="",sw=1.25,opacity=1){return '<path d="'+d+'" transform="'+tr+'" fill="none" stroke="'+outline+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round" opacity="'+opacity+'"/>'}
function leaf(w,id,x,y,angle,scale,shape=0){
 const d=shape%3===0?"M0 0C-20-28-65-58-105-35C-91 4-37 28 0 0Z":shape%3===1?"M0 0C-12-40-48-72-86-63C-88-22-40 12 0 0Z":"M0 0C-32-17-76-18-104 10C-76 42-28 32 0 0Z";
 const tr="translate("+x+" "+y+") rotate("+angle+") scale("+scale+")";
 let s=region(w,id,d,tr,2.1);
 s+=detail("M-99 -28Q-48 -17 0 0",tr,1.25,.85);
 for(let i=0;i<4;i++)s+=detail("M"+(-75+i*17)+" "+(-22+i*4)+"Q"+(-62+i*15)+" "+(-37+i*5)+" "+(-54+i*14)+" "+(-43+i*5),tr,1,.65);
 return s;
}
function flower(w,kind,x,y,scale,key,rotation=0){
 const cfg={
 rose:{n:13,petal:"M0 5C-21-4-38-26-33-49C-28-70-10-77-3-55C3-80 23-81 33-58C44-31 21-5 0 5Z",inner:9},
 peony:{n:17,petal:"M0 7C-17-3-38-20-39-44C-40-69-22-87-9-64C-10-91 15-100 27-76C43-45 25-9 0 7Z",inner:13},
 daisy:{n:18,petal:"M0 6C-12-4-20-29-15-51C-10-70-1-73 2-51C9-73 20-69 24-49C28-24 13-4 0 6Z",inner:0},
 cosmos:{n:8,petal:"M0 7C-22-1-35-24-28-49C-21-69-6-68 0-44C7-69 22-68 29-47C36-22 19-1 0 7Z",inner:0},
 poppy:{n:7,petal:"M0 8C-27 1-45-21-37-45C-31-66-10-73 0-48C10-73 31-66 38-44C46-20 25 2 0 8Z",inner:0},
 tulip:{n:6,petal:"M0 8C-27-5-43-32-33-69C-26-95-9-94 0-65C10-96 28-94 35-68C46-31 27-4 0 8Z",inner:0},
 blossom:{n:5,petal:"M0 4C-18-10-31-29-22-45C-12-61-2-48 0-34C7-54 22-54 28-38C36-18 15-4 0 4Z",inner:0},
 dahlia:{n:22,petal:"M0 7C-13-2-21-25-16-47C-11-66-1-68 2-47C8-69 19-66 23-46C28-23 13-2 0 7Z",inner:14}
 };
 const c=cfg[kind]||cfg.rose,tr="rotate("+rotation+") scale("+scale+")";
 let s='<g transform="translate('+x+" "+y+')">';
 for(let i=0;i<c.n;i++){
  const a=i*360/c.n,sc=i%2?.92:1;
  s+=region(w,key+"-p"+i,c.petal,"rotate("+a+") scale("+sc+")",1.9);
  if(kind==="rose"||kind==="peony"||kind==="dahlia"){
   s+=detail("M0 1Q-5 -19 -3 -38","rotate("+a+") scale("+sc+")",1,.8);
   s+=detail("M-3 -17Q-14 -27 -13 -40M-1 -23Q10 -34 12 -47","rotate("+a+") scale("+sc+")",.8,.6);
  }
 }
 if(c.inner){for(let i=0;i<c.inner;i++){const a=i*360/c.inner;s+=region(w,key+"-i"+i,"M0 4C-13-3-18-18-8-29C3-39 15-19 0 4Z","rotate("+a+") scale(.55)",1.6);}}
 const heart=kind==="blossom"?8:kind==="daisy"||kind==="cosmos"||kind==="poppy"?14:12;
 s+=ellipse(w,key+"-heart",0,0,heart,heart);
 if(kind==="daisy"||kind==="cosmos"||kind==="poppy"||kind==="blossom"){
  for(let i=0;i<20;i++){const a=i*Math.PI*2/20,r=heart*.63;s+='<circle cx="'+(Math.cos(a)*r).toFixed(1)+'" cy="'+(Math.sin(a)*r).toFixed(1)+'" r="1.4" fill="none" stroke="'+outline+'" stroke-width="1"/>';}
 }else{
  s+=detail("M-8 0Q0 -12 8 0Q0 12 -8 0Z","",1.1);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;s+='<circle cx="'+(Math.cos(a)*8).toFixed(1)+'" cy="'+(Math.sin(a)*8).toFixed(1)+'" r="1.3" fill="'+outline+'"/>';}
 }
 s+="</g>";
 return '<g transform="'+tr+'">'+s+'</g>';
}
function fern(w,id,x,y,angle,scale){
 const tr="translate("+x+" "+y+") rotate("+angle+") scale("+scale+")";
 let s=region(w,id+"-stem","M0 0Q18-105 2-235L8-236Q29-105 5 0Z",tr,1.8);
 for(let i=0;i<11;i++){
  const yy=-16-i*19,side=i%2?1:-1;
  const d="M0 0Q"+(side*26)+" -9 "+(side*54)+" -36Q"+(side*29)+" -50 0 0Z";
  s+=region(w,id+"-leaf-"+i,d,"translate("+x+" "+(y+yy*scale)+") rotate("+angle+") scale("+scale+")",1.5);
  s+=detail("M0 0L"+(side*48)+" -34","translate("+x+" "+(y+yy*scale)+") rotate("+angle+") scale("+scale+")",.8,.8);
 }
 return s;
}
function branch(w,id,x,y,angle,scale){
 const tr="translate("+x+" "+y+") rotate("+angle+") scale("+scale+")";
 let s=region(w,id+"-wood","M-5 0Q-17-90-4-190L5-190Q-3-80 7 0Z",tr,2);
 for(let i=0;i<7;i++){
  const xx=-4+i*2,yy=-22-i*24;
  s+=region(w,id+"-bud-"+i,"M0 0C-18-13-16-31 0-38C16-31 18-13 0 0Z","translate("+(x+xx*scale)+" "+(y+yy*scale)+") rotate("+(angle+(i%2?25:-25))+") scale("+(scale*.55)+")",1.5);
  s+=detail("M0 -2Q0 -17 0 -30","translate("+(x+xx*scale)+" "+(y+yy*scale)+") rotate("+(angle+(i%2?25:-25))+") scale("+(scale*.55)+")",.8);
 }
 return s;
}
function butterfly(w,id,x,y,scale){
 const tr="translate("+x+" "+y+") scale("+scale+")";
 let s=region(w,id+"-wingL","M0 0C-17-39-72-57-82-25C-90 4-43 31 0 0Z",tr);
 s+=region(w,id+"-wingR","M0 0C17-39 72-57 82-25C90 4 43 31 0 0Z",tr);
 s+=ellipse(w,id+"-body",0,0,4,23);
 s+=detail("M0 -18Q-19 -43 -27 -38M0 -18Q19 -43 27 -38",tr,1.4);
 for(let i=0;i<3;i++){s+=ellipse(w,id+"-spotL",-22-i*13,-12+i*8,4,6);s+=ellipse(w,id+"-spotR",22+i*13,-12+i*8,4,6);}
 return s;
}
function mushroom(w,id,x,y,scale){
 const tr="translate("+x+" "+y+") scale("+scale+")";
 return region(w,id+"-stem","M-13 0Q-18-34-8-68L8-68Q18-34 13 0Z",tr)+region(w,id+"-cap","M-58-65C-47-119 45-119 58-65Q0-48-58-65Z",tr)+detail("M-47 -64Q0 -82 47 -64",tr)+[0,1,2,3].map(i=>ellipse(w,id+"-spot"+i,-32+i*21,-85,4,5)).join("");
}
function landscape(w,kind){
 let s="";
 // Distant canopy and a quiet forest clearing: separate fillable foliage masses.
 s+=region(w,"sky","M0 0H900V430Q720 380 570 422Q350 360 0 445Z");
 for(let i=0;i<8;i++){
  const x=i*130-30,y=95+(i%3)*28,sc=.9+(i%3)*.15;
  s+=region(w,"canopy-"+i,"M0 0C-45-30-52-83-20-105C-7-147 45-140 55-101C99-90 90-35 53-20Q23 16 0 0Z","translate("+x+" "+y+") scale("+sc+")",2);
  s+=detail("M0 -6Q20 -40 48 -75","translate("+x+" "+y+") scale("+sc+")",1.2,.7);
 }
 s+=region(w,"distant-hill","M0 405Q140 335 270 390Q390 320 510 380Q700 315 900 390V720H0Z");
 s+=region(w,"clearing","M0 555Q170 485 330 560Q510 475 670 545Q790 500 900 550V1120H0Z");
 // Tree trunks and branches frame the bouquet without obscuring it.
 for(let side=0;side<2;side++){
  const x=side?820:65,flip=side?-1:1;
  s+=region(w,"forest-trunk-"+side,"M-37 650Q-12 430 -24 225L-11 0L24 0Q12 245 19 420Q30 550 43 650Z","translate("+x+" 0) scale("+flip+" 1)",2.7);
  for(let j=0;j<4;j++)s+=region(w,"forest-bough-"+side+"-"+j,"M0 0Q"+(flip*42)+" -42 "+(flip*110)+" -112L"+(flip*119)+" -101Q"+(flip*49)+" -25 0 0Z","translate("+(x+flip*5)+" "+(150+j*92)+")",2);
  for(let j=0;j<5;j++){
   const lx=x+flip*(30+j*19),ly=145+j*73;
   s+=region(w,"forest-leaf-"+side+"-"+j,"M0 0C-28-29-27-63 0-76C27-63 28-29 0 0Z","translate("+lx+" "+ly+") rotate("+(flip*(j*17-30))+") scale(.9)",1.8);
  }
 }
 // A few distant flowers and understory clusters.
 for(let i=0;i<9;i++){
  const x=55+i*98,y=635+(i%3)*31;
  s+=flower(w,i%2?"daisy":"cosmos",x,y,.25,"meadow-flower-"+i,i*11);
 }
 for(let i=0;i<3;i++)s+=mushroom(w,"forest-mush-"+i,105+i*315,700+(i%2)*25,.7);
 for(let i=0;i<2;i++)s+=butterfly(w,"forest-butterfly-"+i,175+i*535,260+i*90,.45);
 return s;
}
function bouquet(w,kind){
 let s="",positions=kind==="tulip"?[[245,380,1.02],[450,285,1.08],[660,385,.98],[340,535,.82],[560,540,.86],[130,465,.62],[770,480,.65]]:kind==="wild"?[[220,390,.9],[405,300,1],[600,390,.94],[310,540,.8],[520,535,.82],[125,500,.6],[755,495,.62],[465,470,.7]]:kind==="wood"?[[245,395,.9],[450,300,1],[660,400,.92],[345,545,.78],[560,550,.8],[140,490,.6],[760,490,.6]]:[[235,390,1],[450,285,1.13],[665,395,.98],[340,545,.84],[565,545,.86],[130,485,.64],[770,490,.66]];
 let types=kind==="wild"?["daisy","cosmos","poppy","daisy","cosmos","poppy","daisy","cosmos"]:kind==="tulip"?["tulip","tulip","tulip","tulip","tulip","blossom","blossom"]:kind==="blossom"?["blossom","blossom","blossom","blossom","blossom","blossom","blossom"]:kind==="peony"?["peony","peony","peony","peony","peony","rose","rose"]:kind==="dahlia"?["dahlia","dahlia","dahlia","cosmos","dahlia","daisy","cosmos"]:kind==="wood"?["rose","daisy","cosmos","rose","daisy","blossom","daisy"]:["rose","rose","rose","peony","rose","cosmos","daisy"];
 // Stems first, so all flowers sit naturally in front of their stems.
 positions.forEach((p,i)=>{const endX=p[0],endY=p[1]+75;s+=region(w,"stem-"+i,"M0 0Q"+((endX-450)*.12)+" -190 "+(endX-450)+" -"+(1120-endY)+"L"+((endX-450)+5)+" -"+(1120-endY)+"Q8 -180 6 0Z","translate(450 1010)",1.8)});
 // Dense, individually colorable leaves with midribs and fine vein work.
 const foliage=[[295,735,-38,1.05],[360,810,28,.95],[535,765,-20,1.05],[615,830,35,1],[245,620,-48,.85],[675,625,42,.86],[390,650,155,.82],[520,640,25,.82],[320,485,-38,.72],[585,485,38,.72],[185,790,-28,.92],[715,790,28,.92],[410,455,165,.68],[520,440,10,.7],[280,880,-25,.75],[635,880,25,.75],[450,735,165,.78],[470,835,12,.8]];
 foliage.forEach((a,i)=>s+=leaf(w,"bouquet-leaf-"+i,a[0],a[1],a[2],a[3],i));
 // Ferns and fine filler sprigs give the bouquet an abundant, botanical silhouette.
 s+=fern(w,"fern-left",220,875,-24,.82)+fern(w,"fern-right",685,875,25,.82)+fern(w,"fern-center",475,790,8,.6);
 for(let i=0;i<5;i++){
  const x=275+i*87,y=580+(i%2)*80;
  s+=region(w,"filler-stem-"+i,"M0 0Q-8 -55 0 -110L4 -110Q8 -55 4 0Z","translate("+x+" "+y+")",1.5);
  for(let j=0;j<5;j++)s+=ellipse(w,"filler-bud-"+i+"-"+j,x-12+(j%2)*24,y-25-j*17,5,7);
 }
 positions.forEach((p,i)=>s+=flower(w,types[i]||"rose",p[0],p[1],p[2],"bouquet-bloom-"+i,i*9-18));
 // Small buds, a trailing branch and butterfly add fine detail.
 s+=branch(w,"blossom-spray-left",170,570,-34,.9)+branch(w,"blossom-spray-right",735,590,35,.88);
 s+=butterfly(w,"bouquet-butterfly",725,315,.5);
 // A folded florist-paper wrap, with separately colorable panels and ribbon.
 s+=region(w,"wrap-back","M215 755Q450 825 685 755L590 1040Q450 1090 310 1040Z");
 s+=region(w,"wrap-left","M215 755Q335 815 450 835L310 1040Z");
 s+=region(w,"wrap-right","M685 755Q565 815 450 835L590 1040Z");
 for(let i=0;i<9;i++){
  const x=240+i*52;
  s+=region(w,"wrap-pleat-"+i,"M"+x+" 790L"+(450+(x-450)*.31)+" 1028L"+(459+(x-450)*.31)+" 1028L"+(x+12)+" 790Z", "",1.35);
 }
 s+=detail("M250 785Q450 865 650 785M290 900Q450 975 610 900M330 1005Q450 1050 570 1005","",2);
 s+=region(w,"ribbon-loop-left","M435 914C388 861 315 868 327 920C336 957 395 957 445 930Z");
 s+=region(w,"ribbon-loop-right","M465 914C512 861 585 868 573 920C564 957 505 957 455 930Z");
 s+=region(w,"ribbon-tail-left","M438 927L397 1010L452 970Z")+region(w,"ribbon-tail-right","M462 927L503 1010L448 970Z")+ellipse(w,"ribbon-knot",450,920,22,19);
 return s;
}
function art(w){
 const book=books.find(b=>b.id===w.id)||books[0];
 let s='<svg class="art-svg" viewBox="0 0 900 1120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(book.name)+' intricate botanical coloring illustration">';
 s+='<rect width="900" height="1120" fill="'+(w.paper||papers[0][1])+'"/>';
 s+='<g opacity=".28" fill="none" stroke="'+outline+'" stroke-width="1"><path d="M28 30H872V1090H28Z"/><path d="M42 44H858V1076H42Z"/></g>';
 s+=landscape(w,book.kind)+bouquet(w,book.kind);
 s+='<text x="450" y="1100" text-anchor="middle" font-family="Georgia,serif" font-size="16" letter-spacing="4" fill="'+outline+'">'+esc(book.name.toUpperCase())+'</text></svg>';
 return s;
}
function gallery(){
 root.innerHTML='<div class="library"><header><div><span class="eyebrow">A BOTANICAL ART STUDIO</span><h1>Bloomcraft</h1><p>Color a little world of your own.</p></div><span class="mark">✿</span></header><div class="shelf-title"><span>THE BOTANICAL COLLECTION</span><span>7 ILLUSTRATED PAGES</span></div><section class="shelf">'+books.map(b=>{const w=get(b.id)||fresh(b);return '<button class="book" data-open="'+b.id+'"><span class="preview">'+art(w)+'</span><span class="book-copy"><strong>'+b.name+'</strong><small>'+b.sub+'</small><em>OPEN COLORING PAGE ↗</em></span></button>'}).join("")+'</section><footer>Choose a page · Pick a color · Make it yours</footer></div>';
}
function open(id){
 let w=get(id);if(!w){w=fresh(books.find(b=>b.id===id)||books[0]);state.works.push(w);}
 chosen=0;undoStack=[];
 function render(){
  const b=books.find(x=>x.id===id)||books[0],count=Object.keys(w.fills||{}).length;
  root.innerHTML='<div class="studio"><header class="bar"><button data-back>‹ COLLECTION</button><div class="page-title"><strong>'+b.name+'</strong><small>'+b.sub+'</small></div><button data-undo '+(undoStack.length?"":"disabled")+'>↶</button><button data-reset>RESET</button></header><main class="stage"><div class="paper">'+art(w)+'</div></main><section class="dock"><div class="dock-head"><span>COLOR PALETTE</span><span class="count">'+count+' AREAS COLORED</span><label>PAPER <select data-paper>'+papers.map(p=>'<option value="'+p[1]+'" '+(w.paper===p[1]?"selected":"")+'>'+p[0]+'</option>').join("")+'</select></label></div><div class="swatches">'+palette.map((c,i)=>'<button data-color="'+i+'" class="'+(i===chosen?"active":"")+'" style="--swatch:'+c[1]+'" title="'+c[0]+'"><i></i><span>'+c[0]+'</span></button>').join("")+'</div><div class="tip">TAP AN ENCLOSED SHAPE TO COLOR IT</div></section></div>';
  root.querySelectorAll("[data-region]").forEach(el=>el.addEventListener("click",()=>{undoStack.push({...w.fills});if(undoStack.length>80)undoStack.shift();const k=el.dataset.region;w.fills[k]=palette[chosen][1];w.updated=Date.now();el.setAttribute("fill",w.fills[k]);root.querySelector(".count").textContent=Object.keys(w.fills).length+" AREAS COLORED";root.querySelector("[data-undo]").disabled=false;save();}));
  root.querySelectorAll("[data-color]").forEach(el=>el.addEventListener("click",()=>{chosen=Number(el.dataset.color);root.querySelectorAll("[data-color]").forEach(x=>x.classList.toggle("active",x===el));}));
  root.querySelector("[data-paper]").addEventListener("change",e=>{w.paper=e.target.value;save();render();});
  root.querySelector("[data-back]").addEventListener("click",()=>{save();gallery();});
  root.querySelector("[data-reset]").addEventListener("click",()=>{undoStack.push({...w.fills});w.fills={};save();render();});
  root.querySelector("[data-undo]").addEventListener("click",()=>{if(undoStack.length){w.fills=undoStack.pop();save();render();}});
 }
 render();save();
}
const css=document.createElement("style");
css.textContent='*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#1c2923;color:#f6f0e4;font-family:system-ui,sans-serif}#ua-game-root{height:100dvh;overflow:hidden}button,select{font:inherit;cursor:pointer;color:inherit}.library{height:100%;overflow:auto;padding:clamp(14px,4vw,36px);background:radial-gradient(ellipse at 78% 0%,#50624f,#26372e 52%,#19251f 100%)}.library header{max-width:1180px;margin:0 auto 24px;display:flex;align-items:center;justify-content:space-between}.eyebrow,.shelf-title,footer,.dock-head,.tip{font:9px ui-monospace,monospace;letter-spacing:1.8px;color:#d4bd91}.library h1{font:500 clamp(38px,7vw,64px) Georgia,serif;margin:7px 0 4px}.library header p{margin:0;color:#d0d2c5;font:italic 15px Georgia,serif}.mark{font-size:48px;color:#e3c99a}.shelf-title{max-width:1180px;margin:auto auto 14px;padding-bottom:10px;border-bottom:1px solid #71816d;display:flex;justify-content:space-between}.shelf{max-width:1180px;margin:auto;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.book{padding:0;overflow:hidden;text-align:left;background:#f8f4e9;color:#29352e;border:1px solid #d6c9ad;box-shadow:0 8px 24px #0004;display:flex;flex-direction:column}.preview{height:clamp(230px,31vw,350px);display:block;background:#faf6ec;overflow:hidden}.preview svg{width:100%;height:100%;display:block}.book-copy{padding:12px 15px 14px;display:flex;flex-direction:column;gap:6px}.book-copy strong{font:500 19px Georgia,serif}.book-copy small{min-height:28px;color:#657168;font:12px Georgia,serif}.book-copy em{font:8px ui-monospace,monospace;letter-spacing:1px;color:#8c7047;font-style:normal;margin-top:5px}.library footer{max-width:1180px;margin:22px auto 0;padding:14px 0;border-top:1px solid #71816d}.studio{height:100%;display:flex;flex-direction:column;background:#1c2923}.bar{flex:none;display:flex;align-items:center;gap:8px;padding:8px 11px;background:#293a30;border-bottom:1px solid #73806c}.bar button{padding:8px 10px;border:1px solid #7b8873;background:#354a3a;font:9px ui-monospace,monospace;white-space:nowrap}.bar button:disabled{opacity:.35}.page-title{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}.page-title strong{font:500 16px Georgia,serif}.page-title small{font-size:9px;color:#cbd0c2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:6px;overflow:hidden;background:#1a2721}.paper{height:100%;width:min(100%,calc((100dvh - 188px)*.8));max-width:720px;display:flex;align-items:center;justify-content:center;background:#faf6ec;border:1px solid #aa9e83;box-shadow:0 8px 26px #0006;overflow:hidden}.art-svg{width:100%;height:100%;display:block}.art-svg [data-region]{cursor:pointer;transition:fill .12s}.art-svg [data-region]:hover{stroke:#a27642;stroke-width:3.5}.dock{flex:none;padding:8px 12px max(8px,env(safe-area-inset-bottom));background:#293a30;border-top:1px solid #73806c}.dock-head{display:flex;align-items:center;gap:10px;margin-bottom:8px}.count{color:#f1e7d3}.dock-head label{margin-left:auto;display:flex;align-items:center;gap:5px;white-space:nowrap}.dock-head select{background:#354a3a;border:1px solid #7b8873;padding:5px 7px;font-size:9px}.swatches{display:flex;gap:7px;overflow-x:auto;padding:2px 0 7px;scrollbar-width:thin}.swatches button{flex:none;display:flex;align-items:center;gap:5px;padding:4px 7px;border:1px solid #71816d;border-radius:20px;background:#354a3a;font-size:9px}.swatches button i{width:20px;height:20px;border-radius:50%;background:var(--swatch);border:1px solid #f1e8d8;display:block}.swatches button.active{outline:2px solid #e5ca91;outline-offset:1px;background:#52654c}.tip{text-align:center;font-size:8px;color:#c2cbbb;padding-top:3px}@media(max-width:720px){.library{padding:14px 10px}.shelf{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.preview{height:clamp(190px,54vw,275px)}.book-copy{padding:9px}.book-copy strong{font-size:16px}.book-copy small{font-size:11px}.shelf-title{font-size:8px}.bar{gap:5px;padding:6px}.bar button{padding:7px 8px;font-size:8px}.paper{width:min(100%,calc((100dvh - 180px)*.8))}.dock{padding-left:8px;padding-right:8px}.swatches button span{display:none}.swatches button{padding:4px}.swatches button i{width:22px;height:22px}.dock-head{font-size:8px;gap:6px}.dock-head select{max-width:88px}.tip{font-size:7px}}@media(max-height:680px){.bar{padding:4px}.paper{width:min(100%,calc((100dvh - 158px)*.8))}.dock{padding-top:5px}.swatches{padding-bottom:3px}.swatches button i{width:17px;height:17px}}';
root.appendChild(css);
root.addEventListener("click",e=>{const b=e.target.closest("[data-open]");if(b)open(b.dataset.open);});
books.forEach(b=>{if(!get(b.id))state.works.push(fresh(b));});save();
api.emit("game_started",{game:"bloomcraft",version:5});
gallery();
}});