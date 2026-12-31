window.UA_MINIGAME.register({mount(root,api){
const designs=[
{id:"forest-bouquet",title:"Wildwood Bouquet",sub:"A layered woodland scene with a richly detailed wildflower bouquet",bg:"#e8e1d0",accent:"#53655c",scene:"forest"}];
const materials=["watercolor","chalk","pastel","gradient","metal","glass","ink"];
const backgrounds=[
{id:"paper",name:"Paper",fill:"#f0e7d5"},
{id:"blush",name:"Blush",fill:"#ead7d7"},
{id:"sage",name:"Sage",fill:"#dce5d5"},
{id:"sky",name:"Sky",fill:"#d7e4eb"},
{id:"midnight",name:"Midnight",fill:"#182331"},
{id:"plum",name:"Plum",fill:"#30263b"},
{id:"sunset",name:"Sunset",fill:"url(#canvasGradient)",a:"#f2c6a0",b:"#c67e83"},
{id:"ocean",name:"Ocean",fill:"url(#canvasGradient)",a:"#c3e0dc",b:"#567f8d"}
];
const colors=[["Rose","#e58b9b"],["Coral","#e88768"],["Amber","#e5b35e"],["Lemon","#e8d985"],["Sage","#9fbd91"],["Jade","#58a998"],["Azure","#78a9d6"],["Iris","#aa91d5"],["Lilac","#d4a5d3"],["Ivory","#eee4cb"],["Ink","#45516e"],["Silver","#b8c4ce"]];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const id=()=>"work-"+Math.random().toString(36).slice(2,10); let total=0;
let state=api.getState(); if(!state||!Array.isArray(state.works))state={works:[],active:""};
let active="",material="watercolor",color=0;
const design=id=>designs.find(d=>d.id===id)||designs[0], work=id=>state.works.find(w=>w.id===id);
const count=w=>Object.keys(w.fills||{}).length, pct=w=>total?Math.min(100,Math.round(count(w)/total*100)):0;
const timeLabel=ts=>{const mins=Math.max(0,Math.floor((Date.now()-Number(ts||Date.now()))/60000));if(mins<1)return "just now";if(mins<60)return mins+"m ago";const hrs=Math.floor(mins/60);if(hrs<24)return hrs+"h ago";const days=Math.floor(hrs/24);return days+"d ago"};
function save(){state.active=active;api.setState(state)}
function create(d){return{id:id(),design:d.id,title:d.title,fills:{},background:"paper",customBackground:"",updatedAt:Date.now()}}
function backgroundFill(w){if(w.customBackground)return w.customBackground;return (backgrounds.find(x=>x.id===(w.background||"paper"))||backgrounds[0]).fill}
if(!state.works.length){state.works=[create(designs[0])];save()}
function defs(w){const bg=backgrounds.find(x=>x.id===(w.background||"paper"));let s='<defs><linearGradient id="bgGlow"><stop stop-color="#35434b"/><stop offset="1" stop-color="#0c121d"/></linearGradient><linearGradient id="canvasGradient" x1="0" y1="0" x2="1" y2="1"><stop stop-color="'+(bg?.a||"#f2c6a0")+'"/><stop offset="1" stop-color="'+(bg?.b||"#c67e83")+'"/></linearGradient>';colors.forEach((c,i)=>{s+='<linearGradient id="watercolor-'+i+'" x2="1" y2="1"><stop stop-color="'+c[1]+'" stop-opacity=".65"/><stop offset=".5" stop-color="'+c[1]+'"/><stop offset="1" stop-color="'+c[1]+'" stop-opacity=".7"/></linearGradient><linearGradient id="chalk-'+i+'" y2="1"><stop stop-color="'+c[1]+'"/><stop offset="1" stop-color="'+c[1]+'" stop-opacity=".72"/></linearGradient><linearGradient id="pastel-'+i+'" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".4"/><stop offset=".3" stop-color="'+c[1]+'"/><stop offset="1" stop-color="'+c[1]+'"/></linearGradient><linearGradient id="gradient-'+i+'" x2="1" y2="1"><stop stop-color="'+c[1]+'"/><stop offset=".5" stop-color="#f5d8a0"/><stop offset="1" stop-color="'+c[1]+'" stop-opacity=".5"/></linearGradient><linearGradient id="metal-'+i+'" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".2" stop-color="'+c[1]+'"/><stop offset=".5" stop-color="#fff" stop-opacity=".8"/><stop offset=".8" stop-color="'+c[1]+'"/><stop offset="1" stop-color="#29313b"/></linearGradient><linearGradient id="glass-'+i+'" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".8"/><stop offset=".3" stop-color="'+c[1]+'" stop-opacity=".8"/><stop offset="1" stop-color="'+c[1]+'" stop-opacity=".35"/></linearGradient><pattern id="ink-'+i+'" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="'+c[1]+'"/><path d="M-2 8L8-2M2 10L10 2" stroke="#18202b" stroke-opacity=".45"/></pattern><pattern id="chalkTexture-'+i+'" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="url(#chalk-'+i+')"/><path d="M2 5l4-1m3 8l5-2m-2-7l3 1" stroke="#fff" stroke-opacity=".2"/></pattern>'});return s+'</defs>'}
function paint(w,p){const v=w.fills&&w.fills[p];if(!v)return null;const a=v.split("|"),m=materials.includes(a[0])?a[0]:"watercolor",n=Math.max(0,Math.min(11,Number(a[1])||0));return m==="chalk"?"url(#chalkTexture-"+n+")":m==="ink"?"url(#ink-"+n+")":"url(#"+m+"-"+n+")"}
function lineColor(w){const hex=w.customBackground||(backgrounds.find(x=>x.id===(w.background||"paper"))||backgrounds[0]).fill;const m=/^#([0-9a-f]{6})$/i.exec(hex);if(!m)return "#35414b";const n=parseInt(m[1],16),r=n>>16,g=(n>>8)&255,b=n&255;return (r*.299+g*.587+b*.114)>150?"#35414b":"#e7e2d6"}
function region(w,p,d,t){const done=!!(w.fills&&w.fills[p]),line=lineColor(w);return '<path data-piece="'+p+'" d="'+d+'" transform="'+t+'" fill="'+(paint(w,p)||"transparent")+'" stroke="'+line+'" stroke-opacity="'+(done?".9":".82")+'" stroke-width="2.2" stroke-linejoin="round" class="art-piece '+(done?"is-filled":"")+'"/>'}
function flower(w,n,x,y,scale,rotation,petals=14,innerPetals=8){let s='<g transform="translate('+x+' '+y+') rotate('+rotation+') scale('+scale+')">',p="M0 4C-24-16-30-60 0-91C30-60 24-16 0 4Z",inner="M0 2C-16-13-19-43 0-65C19-43 16-13 0 2Z";for(let i=0;i<petals;i++)s+=region(w,"flower-"+n+"-petal-"+i,p,"rotate("+(i*360/petals)+")");for(let i=0;i<innerPetals;i++)s+=region(w,"flower-"+n+"-inner-"+i,inner,"rotate("+(i*360/innerPetals+180/petals)+")");s+=region(w,"flower-"+n+"-heart","M0-24C18-24 30-10 30 7C30 24 17 37 0 37C-17 37-30 24-30 7C-30-10-18-24 0-24Z","")+'</g>';return s}
function leaf(w,n,x,y,r,scale){return region(w,"leaf-"+n,"M0 0C-17-28-67-52-103-112C-53-126-9-75 0 0Z","translate("+x+" "+y+") rotate("+r+") scale("+scale+")")}
function bud(w,n,x,y,scale,rotation){let s='<g transform="translate('+x+' '+y+') rotate('+rotation+') scale('+scale+')">',p="M0 5C-27-12-27-52 0-78C27-52 27-12 0 5Z";for(let i=0;i<4;i++)s+=region(w,"bud-"+n+"-petal-"+i,p,"rotate("+(i*90)+")");s+=region(w,"bud-"+n+"-heart","M0-12C10-12 17-4 17 6C17 16 9 23 0 23C-9 23-17 16-17 6C-17-4-10-12 0-12Z","")+'</g>';return s}
function art(w,mini){
let pieces=0;
const add=(key,d,transform="")=>{pieces++;return region(w,key,d,transform)};
let s='<svg class="bloom-art-svg" viewBox="0 0 900 1000" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(w.title)+' illustrated woodland wildflower bouquet">'+defs(w)+'<rect data-canvas-bg width="900" height="1000" fill="'+backgroundFill(w)+'"/>';
// Distant woodland is built from broad, calm colorable silhouettes.
s+=add("distant-hill-left","M0 420Q120 330 245 390Q330 420 420 365L420 650H0Z");
s+=add("distant-hill-right","M470 400Q590 330 700 385Q810 330 900 390V680H470Z");
s+=add("woodland-shadow","M0 650Q180 585 330 650Q520 590 690 640Q810 600 900 655V1000H0Z");
const trunks=[
["M55 0Q85 130 72 255Q63 420 100 590L43 590Q18 420 30 250Q35 100 0 0Z","translate(28 0)"],
["M0 0Q28 120 15 245Q2 410 45 650L-12 650Q-48 420-30 230Q-22 100-48 0Z","translate(225 0)"],
["M0 0Q-18 145 8 290Q28 440-5 690L-58 690Q-32 445-48 285Q-65 120-48 0Z","translate(710 0)"],
["M0 0Q22 120 6 270Q-8 445 35 610L-20 610Q-55 430-40 260Q-35 110-58 0Z","translate(865 0)"]
];
trunks.forEach((v,i)=>s+=add("tree-trunk-"+i,v[0],v[1]));
// Bark ribbons give the trunks natural structure without cluttering the foreground.
[
["M0 0Q16 120 8 260L18 410L8 410Q-2 260-10 0Z","translate(72 35)"],
["M0 0Q-8 135 6 260L-3 390L-14 390Q-5 260-12 0Z","translate(247 30)"],
["M0 0Q-15 125-5 255L-12 405L-23 405Q-18 255-12 0Z","translate(675 45)"],
["M0 0Q14 120 5 250L15 390L4 390Q-5 250-11 0Z","translate(848 30)"]
].forEach((v,i)=>s+=add("bark-detail-"+i,v[0],v[1]));
// Branches and individually colorable leaves form an overhead canopy.
[
["M0 0Q120 75 220 5Q285-38 350 8Q285-12 220 28Q110 98 0 12Z","translate(20 145)"],
["M0 0Q-70 65-125 15Q-190-35-260 5Q-190-62-125-4Q-65 40 0-12Z","translate(880 160)"],
["M0 0Q90-65 165-25Q220 10 285-35Q215-8 165-4Q85-40 0 12Z","translate(260 95)"]
].forEach((v,i)=>s+=add("canopy-branch-"+i,v[0],v[1]));
const canopy=[
[70,90,-32],[125,112,22],[185,75,-8],[255,98,32],[330,60,-24],[405,90,16],[500,70,-18],[575,100,28],[650,65,-24],[730,95,18],[805,75,-12],[865,120,32],
[35,205,18],[110,220,-20],[205,180,25],[290,190,-12],[390,175,18],[505,190,-28],[615,185,20],[715,195,-15],[810,210,26],[885,220,-20]
];
canopy.forEach((v,i)=>{
const d=i%3===0?"M0 0C-32-18-48-54-30-82C-4-96 26-65 0 0Z":i%3===1?"M0 0C-42-10-61-42-45-72C-14-83 18-42 0 0Z":"M0 0C-22-35-18-72 12-88C43-62 28-20 0 0Z";
s+=add("canopy-leaf-"+i,d,"translate("+v[0]+" "+v[1]+") rotate("+v[2]+") scale(.9)");
});
// Mid-ground shrubs, with varied leaf silhouettes and breathing room.
const shrub=[
[55,500,-35],[100,470,25],[145,510,-18],[755,485,25],[810,450,-28],[855,510,18],
[30,610,18],[95,590,-24],[160,625,32],[730,615,-25],[800,590,22],[870,630,-18]
];
shrub.forEach((v,i)=>s+=add("shrub-leaf-"+i,"M0 0C-38-15-52-52-28-76C5-81 34-43 0 0Z","translate("+v[0]+" "+v[1]+") rotate("+v[2]+")"));
// Ferns rise from the forest floor; fronds are distinct broad shapes, not tangled scribbles.
for(let f=0;f<4;f++){
const x=[65,165,735,840][f], y=[850,885,865,845][f], dir=f<2?1:-1;
s+=add("fern-spine-"+f,"M0 0Q"+(dir*28)+"-105 0-225L"+(dir*9)+"-225Q"+(dir*8)+"-105 -10 0Z","translate("+x+" "+y+")");
for(let j=0;j<7;j++){
const yy=-22-j*27, side=(j%2?1:-1)*dir;
s+=add("fern-frond-"+f+"-"+j,"M0 0Q"+(side*34)+"-8 "+(side*62)+"-38Q"+(side*35)+"-52 0 0Z","translate("+(x+side*j*2)+" "+(y+yy)+")");
}
}
// Bouquet stems: six elegant, separated arcs converge into a tied arrangement.
[
["M0 0Q-18-145 18-320L25-320Q-8-145 10 0Z","translate(285 925)"],
["M0 0Q22-170-8-390L0-390Q34-170 10 0Z","translate(390 925)"],
["M0 0Q-5-165 22-440L30-440Q5-165 10 0Z","translate(485 925)"],
["M0 0Q-22-160 8-370L16-370Q-5-160 10 0Z","translate(575 925)"],
["M0 0Q25-135-12-300L-4-300Q35-135 10 0Z","translate(665 925)"],
["M0 0Q-8-120 15-250L22-250Q0-120 10 0Z","translate(735 925)"]
].forEach((v,i)=>s+=add("bouquet-stem-"+i,v[0],v[1]));
// Large, naturally varied leaves alternate along the stems.
const leaves=[
[260,760,-42,.95],[335,700,35,.82],[365,805,-28,.9],[430,740,42,.88],[455,850,-35,.9],[510,760,28,.88],
[550,825,-38,.92],[610,735,38,.9],[650,835,-25,.86],[700,780,42,.82],[300,865,22,.8],[585,890,-30,.8],
[390,620,-55,.72],[490,650,44,.75],[635,650,-38,.78],[720,690,32,.72]
];
leaves.forEach((v,i)=>s+=add("bouquet-leaf-"+i,"M0 0C-28-40-78-58-112-122C-53-130-6-76 0 0Z","translate("+v[0]+" "+v[1]+") rotate("+v[2]+") scale("+v[3]+")"));
// A botanical bloom uses softly irregular petals and a detailed, segmented seed heart.
function bloom(name,x,y,scale,rotation,petalCount,shape){
s+='<g transform="translate('+x+' '+y+') rotate('+rotation+') scale('+scale+')">';
const forms=[
"M0 8C-25-14-39-55-25-91C-16-119 7-130 19-105C38-67 22-23 0 8Z",
"M0 8C-34-9-54-45-43-78C-33-112-7-125 12-99C31-66 23-22 0 8Z",
"M0 8C-20-19-30-56-13-91C2-122 25-116 31-84C37-49 20-13 0 8Z"
];
for(let i=0;i<petalCount;i++){
const twist=(i%3-1)*4, len=0.91+(i%4)*.045;
s+=add(name+"-petal-"+i,forms[i%3],"rotate("+(i*360/petalCount+twist)+") scale("+len+")");
}
const innerCount=Math.max(5,Math.floor(petalCount*.65));
for(let i=0;i<innerCount;i++){
const a=i*360/innerCount+13;
s+=add(name+"-inner-"+i,"M0 0C-17-12-21-38-5-55C12-61 23-34 0 0Z","rotate("+a+") scale(.67)");
}
s+=add(name+"-heart","M0-25C25-25 42-7 40 16C38 40 18 54-2 50C-28 45-43 24-36 2C-31-14-17-25 0-25Z");
for(let i=0;i<9;i++){
const a=i*40,xx=Math.cos(a*Math.PI/180)*23,yy=12+Math.sin(a*Math.PI/180)*22;
s+=add(name+"-seed-"+i,"M-4-5C-1-11 6-9 7-3C7 3 1 7-4 3Z","translate("+xx+" "+yy+")");
}
s+='</g>';
}
bloom("moon-daisy",285,455,1.02,-10,13,0);
bloom("wild-rose",565,410,1.08,8,11,0);
bloom("aster",435,620,.72,-5,15,0);
// Smaller bell-shaped flowers and buds soften the silhouette.
[
[175,570,-20,.62],[700,565,18,.62],[385,330,-8,.48],[675,300,18,.46]
].forEach((v,i)=>{
const x=v[0],y=v[1],r=v[2],sc=v[3];
s+='<g transform="translate('+x+' '+y+') rotate('+r+') scale('+sc+')">';
s+=add("bell-"+i+"-left","M0 0C-34-20-48-62-25-83C-2-78 5-35 0 0Z");
s+=add("bell-"+i+"-right","M0 0C34-20 48-62 25-83C2-78-5-35 0 0Z");
s+=add("bell-"+i+"-base","M-12-8Q0-22 12-8L7 8H-7Z");
s+='</g>';
});
for(let i=0;i<8;i++){
const x=210+i*68,y=300+(i%3)*32;
s+=add("bud-leaf-"+i,"M0 0C-22-18-27-45-7-61C14-48 17-20 0 0Z","translate("+x+" "+y+") rotate("+(-40+i*12)+") scale(.65)");
}
// Woodland mushrooms, with separate cap, underside, stem and spots.
for(let i=0;i<3;i++){
const x=[125,770,835][i],y=[885,900,870][i],sc=[.8,1,.62][i];
s+='<g transform="translate('+x+' '+y+') scale('+sc+')">';
s+=add("mushroom-"+i+"-stem","M-12 0Q-16-40-9-73L11-73Q17-35 13 0Z");
s+=add("mushroom-"+i+"-underside","M-53-72Q0-91 53-72L42-59Q0-48-42-59Z");
s+=add("mushroom-"+i+"-cap","M-57-72C-44-133 39-137 57-72Z");
for(let j=0;j<3;j++)s+=add("mushroom-"+i+"-spot-"+j,"M-7-5C-3-13 5-13 8-5C6 3-4 4-7-5Z","translate("+(-28+j*28)+" -91)");
s+='</g>';
}
// Ground cover: calm grasses, seed heads and stones frame the composition.
for(let i=0;i<12;i++){
const x=25+i*78, side=i%2?1:-1;
s+=add("grass-blade-"+i,"M0 0Q"+(side*18)+"-35 "+(side*7)+"-76Q"+(side*31)+"-40 0 0Z","translate("+x+" 985)"");
}
for(let i=0;i<6;i++){
const x=55+i*150;
s+=add("forest-stone-"+i,"M-35 0Q-30-26-8-23Q10-37 33-13Q40 2 17 8L-24 7Z","translate("+x+" 988)");
}
s+='</svg>';
total=pieces;
return s;
}
function thumb(d){return '<svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="68" fill="'+d.bg+'"/>'+Array.from({length:12},(_,i)=>'<ellipse cx="70" cy="40" rx="13" ry="28" transform="rotate('+(i*30)+' 70 70)" fill="'+d.accent+'" fill-opacity=".7" stroke="#f2dfb8" stroke-opacity=".5"/>').join("")+'<circle cx="70" cy="70" r="16" fill="#e8c987"/></svg>'}
function gallery(){active="";let list=state.works.slice().sort((a,b)=>b.updatedAt-a.updatedAt).map(w=>{const illustration=art(w,true);return '<button class="work-card" data-open="'+w.id+'"><span class="work-art">'+illustration+'</span><span class="work-copy"><strong>'+esc(w.title)+'</strong><small>'+esc(design(w.design).sub)+'</small><i class="progress"><b style="width:'+pct(w)+'%"></b></i><em>'+count(w)+' / '+total+' PIECES · '+pct(w)+'%</em><small class="updated">UPDATED '+timeLabel(w.updatedAt)+'</small></span></button>'}).join("");root.innerHTML='<div class="studio"><header class="studio-head"><div><span class="eyebrow">YOUR BOTANICAL ATELIER</span><h1>Bloomcraft</h1><p>Return to a piece or start a new composition.</p></div><span class="sigil">✳</span></header><section><div class="section-label"><span>YOUR WORKS</span><span>'+state.works.length+' CANVASES</span></div><div class="work-grid">'+list+'</div></section><section class="new-work"><span class="eyebrow">BEGIN SOMETHING NEW</span><h2>Start a new artwork</h2><p>One detailed stencil. A fresh canvas every time.</p><div class="design-grid">'+designs.map(d=>'<button class="design-card" data-new="'+d.id+'"><span class="design-thumb">'+thumb(d)+'</span><strong>'+d.title+'</strong><small>'+d.sub+'</small><em>START A PIECE ↗</em></button>').join("")+'</div></section><footer>Your progress saves automatically.</footer></div>'}
function play(id){const w=work(id);if(!w)return gallery();active=id;material="watercolor";color=0;const illustration=art(w,false);root.innerHTML='<div class="play"><header class="play-head"><button data-gallery>‹ STUDIO</button><div class="play-title"><strong>'+esc(w.title)+'</strong><small>'+esc(design(w.design).sub)+'</small></div><span class="piece-count">'+count(w)+'<i> / '+total+'</i></span></header><div class="play-progress"><b style="width:'+pct(w)+'%"></b></div><main class="art-stage"><div class="art-frame">'+illustration+'</div><small class="hint">Choose a material and color, then tap any region.</small></main><section class="dock"><div class="dock-head"><span>MATERIAL</span><b data-material-name>WATERCOLOR</b><span class="selected-color" data-color-preview><i style="background:#e58b9b"></i>Rose</span><small data-left>'+(total-count(w))+' REGIONS LEFT</small></div><div class="materials">'+materials.map(m=>'<button data-material="'+m+'">'+m.toUpperCase()+'</button>').join("")+'</div><div class="colors">'+colors.map((c,i)=>'<button data-color="'+i+'" style="--swatch:'+c[1]+'" aria-label="'+c[0]+'" title="'+c[0]+'"><i></i><span>'+c[0]+'</span></button>').join("")+'</div><div class="background-tools"><span>BACKGROUND</span><div class="background-swatches">'+backgrounds.map(b=>'<button data-bg="'+b.id+'" class="'+((w.background||"paper")===b.id&&!w.customBackground?"active":"")+'" style="--swatch:'+(b.a||b.fill)+'" title="'+b.name+'" aria-label="'+b.name+'"></button>').join("")+'</div><label class="custom-bg">CUSTOM <input type="color" data-custom-bg value="'+(w.customBackground||"#f0e7d5")+'"></label></div></section><div class="toast" aria-live="polite"></div></div>';
const svg=root.querySelector("svg");svg.querySelectorAll("[data-piece]").forEach(piece=>piece.addEventListener("click",()=>{const pid=piece.getAttribute("data-piece");w.fills=w.fills||{};w.fills[pid]=material+"|"+color;w.updatedAt=Date.now();piece.setAttribute("fill",paint(w,pid));piece.classList.add("is-filled");piece.setAttribute("stroke","#f0dfbc");root.querySelector(".piece-count").innerHTML=count(w)+'<i> / '+total+'</i>';root.querySelector("[data-left]").textContent=Math.max(0,total-count(w))+" PIECES LEFT";root.querySelector(".play-progress b").style.width=pct(w)+"%";root.querySelector(".toast").textContent="PIECE PLACED · "+colors[color][0].toUpperCase()+" "+material.toUpperCase();save()}));
root.querySelectorAll("[data-material]").forEach(b=>b.addEventListener("click",()=>{material=b.dataset.material;root.querySelectorAll("[data-material]").forEach(x=>x.classList.toggle("active",x===b));root.querySelector("[data-material-name]").textContent=material.toUpperCase()}));
root.querySelectorAll("[data-color]").forEach(b=>b.addEventListener("click",()=>{color=Number(b.dataset.color);root.querySelectorAll("[data-color]").forEach(x=>x.classList.toggle("active",x===b));root.querySelector("[data-color-preview]").innerHTML='<i style="background:'+colors[color][1]+'"></i>'+colors[color][0]}));
function applyBg(){const rect=root.querySelector("[data-canvas-bg]");if(rect)rect.setAttribute("fill",backgroundFill(w));const bg=backgrounds.find(x=>x.id===(w.background||"paper"));const stops=root.querySelectorAll("#canvasGradient stop");if(bg&&stops.length>1){stops[0].setAttribute("stop-color",bg.a||"#f2c6a0");stops[1].setAttribute("stop-color",bg.b||"#c67e83")}const ln=lineColor(w);root.querySelectorAll("[data-piece]").forEach(p=>p.setAttribute("stroke",ln));save()}
root.querySelectorAll("[data-bg]").forEach(b=>b.addEventListener("click",()=>{w.background=b.dataset.bg;w.customBackground="";root.querySelectorAll("[data-bg]").forEach(x=>x.classList.toggle("active",x===b));applyBg()}));
root.querySelector("[data-custom-bg]").addEventListener("input",e=>{w.customBackground=e.target.value;root.querySelectorAll("[data-bg]").forEach(x=>x.classList.remove("active"));applyBg()});
root.querySelector("[data-gallery]").addEventListener("click",()=>{save();gallery()});save()}
const style=document.createElement("style");style.textContent=`
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#0b1018;color:#e9e5d9;font-family:system-ui,sans-serif}#ua-game-root{height:100dvh;overflow:hidden}button{font:inherit;color:inherit;cursor:pointer}.studio{height:100%;overflow:auto;padding:clamp(15px,4vw,34px);background:radial-gradient(ellipse at 80% 0%,#263444,#111a26 45%,#0b1018 80%);overscroll-behavior:contain}.studio-head{display:flex;justify-content:space-between;align-items:center;max-width:1100px;margin:0 auto 25px}.eyebrow,.section-label,footer{font-size:9px;letter-spacing:2px;color:#b7a47e}.studio-head h1{margin:7px 0 3px;font:500 clamp(32px,6vw,52px) Georgia,serif}.studio-head p,.new-work p{margin:0;color:#9ba9ad;font:13px Georgia,serif}.sigil{font-size:40px;color:#d9bd8b}.studio>section{max-width:1100px;margin:0 auto 30px}.section-label{display:flex;align-items:center;gap:12px;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid #3a4147}.work-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr));gap:13px;padding-top:14px}.studio .work-card{display:grid;grid-template-columns:112px minmax(0,1fr);gap:12px;align-items:center;width:100%;min-width:0;padding:9px;border:1px solid #39454b;background:linear-gradient(140deg,#1c2933,#121b25);text-align:left;overflow:hidden}.studio .work-art{display:block;width:112px;height:125px;min-width:0;overflow:hidden;border:1px solid #5a5140}.studio .work-art svg{display:block;width:100%;height:100%;object-fit:cover}.studio .work-copy{display:flex;min-width:0;flex-direction:column;gap:6px;overflow:hidden}.studio .work-copy strong,.studio .work-copy small,.studio .work-copy em{display:block;min-width:0;overflow-wrap:anywhere;line-height:1.35}.studio .work-copy em{white-space:normal}.studio .progress{width:100%}.work-copy strong,.design-card strong{font:500 16px Georgia,serif}.work-copy small,.design-card small{font-size:10px;color:#a2afb1}.progress,.play-progress{height:3px;background:#39434a;overflow:hidden}.progress b,.play-progress b{display:block;height:100%;background:#d3b77f}.work-copy em,.design-card em{font:8px ui-monospace,monospace;color:#c9b68e;font-style:normal}.updated{color:#75868c!important}.new-work{padding-top:18px;border-top:1px solid #303b43}.new-work h2{margin:7px 0 4px;font:500 23px Georgia,serif}.design-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:16px}.design-card{display:flex;min-width:0;flex-direction:column;align-items:flex-start;gap:6px;padding:9px;border:1px solid #3b4549;background:#121d25;text-align:left}.design-thumb{width:100%;aspect-ratio:1.2;overflow:hidden}.design-thumb svg{width:100%;height:100%}.studio footer{max-width:1100px;margin:auto;padding:15px 0;border-top:1px solid #303b43}.play{height:100%;display:flex;flex-direction:column;overflow:hidden;background:#0c121c}.play-head{display:flex;flex:none;align-items:center;gap:12px;padding:9px 12px;background:#121c27;border-bottom:1px solid #35414a}.play-head button{border:1px solid #59616a;background:#1c2934;padding:8px 10px;font:9px ui-monospace,monospace}.play-title{display:flex;flex:1;min-width:0;flex-direction:column;gap:2px}.play-title strong{font:500 15px Georgia,serif}.play-title small{font-size:9px;color:#9da9ad}.piece-count{font:18px Georgia,serif;color:#e6c991;white-space:nowrap}.piece-count i{font:10px ui-monospace,monospace;color:#85959a;font-style:normal}.play-progress{flex:none;height:3px}.art-stage{display:flex;flex:1;min-height:0;flex-direction:column;align-items:center;justify-content:center;padding:5px 8px 2px;overflow:hidden}.art-frame{height:100%;width:min(100%,calc((100dvh - 180px)*.9));max-width:620px;min-height:0;display:flex;align-items:center;justify-content:center;background:#17212b;border:1px solid #554b3c;overflow:hidden}.art-frame svg{width:100%;height:100%;object-fit:contain;touch-action:manipulation}.art-piece{cursor:pointer;transition:fill .18s ease,filter .18s ease}.art-piece:active{filter:brightness(1.3)}.hint{flex:none;padding:5px 0 1px;color:#87969a;font:8px ui-monospace,monospace;letter-spacing:1px}.dock{flex:none;padding:8px 12px max(9px,env(safe-area-inset-bottom));background:#131e29;border-top:1px solid #35414a}.dock-head{display:flex;align-items:center;gap:9px;margin-bottom:7px;color:#c6b48c;font:8px ui-monospace,monospace;letter-spacing:1px}.dock-head b{color:#f0e4c8}.selected-color{display:flex;align-items:center;gap:5px;color:#e7dfcc;font:9px ui-monospace,monospace}.selected-color i{display:inline-block;width:12px;height:12px;border:1px solid #d8cfb8;border-radius:50%;background:#e58b9b}.dock-head small{margin-left:auto;color:#829399}.materials,.colors{display:flex;gap:7px;overflow-x:auto;padding:2px 0 7px;scrollbar-width:none}.materials button{flex:none;padding:7px 9px;border:1px solid #45535d;background:#1b2935;color:#b6c1c0;font:8px ui-monospace,monospace}.materials button.active{border-color:#e0c58c;background:#3a3428;color:#fff0c9}.colors{padding-bottom:1px}.colors button{flex:none;display:flex;align-items:center;gap:5px;padding:3px 7px 3px 4px;border:1px solid #45535d;border-radius:14px;background:#1b2935;color:#c3cbc7;font:8px ui-monospace,monospace}.colors button i{display:block;width:15px;height:15px;border:1px solid #a8b0b1;border-radius:50%;background:var(--swatch)}.colors button span{display:block}.colors button.active{border-color:#f0dfbc;background:#3a3428;color:#fff0c9;box-shadow:0 0 0 1px #f0dfbc}.background-tools{display:flex;align-items:center;gap:9px;padding-top:7px;border-top:1px solid #35414a;color:#9eaaa9;font:8px ui-monospace,monospace;letter-spacing:1px}.background-swatches{display:flex;gap:6px;flex:1;overflow-x:auto}.background-swatches button{flex:none;width:21px;height:21px;border-radius:50%;border:2px solid #718087;background:var(--swatch)}.background-swatches button.active{outline:2px solid #f0dfbc;outline-offset:2px}.custom-bg{display:flex;align-items:center;gap:5px;white-space:nowrap}.custom-bg input{width:27px;height:24px;padding:0;border:1px solid #718087;background:transparent}.toast{position:absolute;left:50%;bottom:140px;transform:translateX(-50%);padding:6px 10px;background:#18242ddd;color:#e6d8b8;font:8px ui-monospace,monospace;white-space:nowrap;pointer-events:none}
@media(max-width:560px){.studio{padding:16px 13px}.studio-head{margin-bottom:20px}.work-grid{grid-template-columns:1fr}.design-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.work-card{grid-template-columns:104px 1fr}.work-art{width:104px;height:112px}.art-frame{width:min(100%,calc((100dvh - 174px)*.86));max-width:100%}.dock{padding-left:9px;padding-right:9px}.materials button{padding:7px 8px}.colors button{padding:3px 6px}.colors button i{width:14px;height:14px}.toast{bottom:106px}}
@media(max-height:650px){.play-head{padding:5px 9px}.art-frame{width:min(100%,calc((100dvh - 180px)*.86))}.dock{padding-top:5px}.materials button{padding:5px 7px}.colors button{padding:2px 5px}.colors button i{width:12px;height:12px}}
`;root.appendChild(style);
root.addEventListener("click",e=>{const t=e.target.closest("[data-open],[data-new]");if(!t)return;if(t.dataset.open)play(t.dataset.open);if(t.dataset.new){const w=create(design(t.dataset.new));state.works.push(w);save();play(w.id)}});
api.emit("game_started",{game:"bloomcraft",version:2});gallery();
}});