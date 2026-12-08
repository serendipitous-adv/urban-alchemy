type Point3 = { x: number; y: number; z: number };
type Pose = "idle" | "approach" | "inspect" | "pluck" | "tada" | "curtsy" | "return";
let actor: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let active = false;
let frame = 0;
let animationFrame = 0;
let lastTime = 0;
let pose: Pose = "idle";
let poseStarted = 0;
let home = { x: 28, y: 0 };
let position = { x: 28, y: 0 };
let target = { x: 28, y: 0 };
let punctuation: HTMLSpanElement | null = null;
let punctuationHome = "";
let performanceTimer = 0;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const ease = (t: number) => t * t * (3 - 2 * t);
function setPose(next: Pose): void { pose = next; poseStarted = performance.now(); }
function makePunctuationTarget(): boolean {
  if (punctuation?.isConnected) return true;
  const intro = document.querySelector<HTMLElement>(".lobby .intro");
  if (!intro) return false;
  const text = intro.firstChild;
  if (!text || text.nodeType !== Node.TEXT_NODE) return false;
  const value = text.textContent ?? "";
  const dotAt = value.lastIndexOf(".");
  if (dotAt < 0 || dotAt !== value.trimEnd().length - 1) return false;
  punctuationHome = ".";
  const before = value.slice(0, dotAt);
  const after = value.slice(dotAt + 1);
  const span = document.createElement("span");
  span.className = "lobby-actor__punctuation";
  span.textContent = ".";
  const fragment = document.createDocumentFragment();
  fragment.append(document.createTextNode(before), span, document.createTextNode(after));
  text.parentNode?.replaceChild(fragment, text);
  punctuation = span;
  return true;
}
function restorePunctuation(): void {
  if (!punctuation) return;
  const parent = punctuation.parentNode;
  if (parent) parent.replaceChild(document.createTextNode(punctuationHome), punctuation);
  punctuation = null;
}
function beginPerformance(): void {
  if (!active || document.visibilityState !== "visible" || pose !== "idle" || !makePunctuationTarget()) return;
  const rect = punctuation!.getBoundingClientRect();
  const width = actor!.width / devicePixelRatio;
  const height = actor!.height / devicePixelRatio;
  target = {
    x: clamp(rect.left + rect.width / 2 - width * .55, 12, window.innerWidth - width - 8),
    y: clamp(rect.top - height * .62, 70, window.innerHeight - height - 48)
  };
  setPose("approach");
}
function finishPerformance(): void {
  restorePunctuation();
  target = { ...home };
  setPose("return");
}
function project(p: Point3, yaw: number, pitch: number): { x: number; y: number; z: number } {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const x = p.x * cy - p.z * sy;
  const z = p.x * sy + p.z * cy;
  const y = p.y * cp - z * sp;
  const depth = p.y * sp + z * cp + 5.8;
  const scale = 178 / depth;
  return { x: 76 + x * scale, y: 166 - y * scale, z: depth };
}
function segment(a: Point3, b: Point3, radius: number, yaw: number, pitch: number, phase: number): Array<{x:number;y:number;z:number}> {
  const dx=b.x-a.x, dy=b.y-a.y, dz=b.z-a.z;
  const length=Math.hypot(dx,dy,dz)||1;
  const ux=dx/length, uy=dy/length, uz=dz/length;
  const side={x:-uz,y:0,z:ux};
  const sideLen=Math.hypot(side.x,side.z)||1;
  side.x=side.x/sideLen*radius; side.z=side.z/sideLen*radius;
  const depth={x:uy*side.z,y:uz*side.x-ux*side.z,z:-uy*side.x};
  const r2={x:depth.x*0.65,y:depth.y*0.65,z:depth.z*0.65};
  const points=[
    {x:a.x+side.x,y:a.y+side.y,z:a.z+side.z},{x:a.x-side.x,y:a.y-side.y,z:a.z-side.z},
    {x:b.x+side.x,y:b.y+side.y,z:b.z+side.z},{x:b.x-side.x,y:b.y-side.y,z:b.z-side.z},
    {x:a.x+r2.x,y:a.y+r2.y,z:a.z+r2.z},{x:b.x+r2.x,y:b.y+r2.y,z:b.z+r2.z}
  ];
  return points.map(p=>project(p,yaw+Math.sin(phase)*.025,pitch));
}
function drawSegment(a: Point3,b: Point3,r:number,yaw:number,pitch:number,phase:number,glow=1):void {
  const p=segment(a,b,r,yaw,pitch,phase);
  const faces=[[0,2,4],[2,5,4],[1,4,3],[3,4,5],[0,1,2],[1,3,2]];
  const sorted=faces.map(face=>({face,z:face.reduce((s,i)=>s+p[i].z,0)/3})).sort((a,b)=>b.z-a.z);
  for(const item of sorted){
    const [a1,b1,c1]=item.face.map(i=>p[i]);
    context!.beginPath(); context!.moveTo(a1.x,a1.y); context!.lineTo(b1.x,b1.y); context!.lineTo(c1.x,c1.y); context!.closePath();
    context!.fillStyle=`rgba(104,210,151,${.025+glow*.025})`; context!.fill();
    context!.strokeStyle=`rgba(171,244,199,${.24+glow*.32})`; context!.lineWidth=.8; context!.stroke();
  }
}
function drawJoint(p:Point3,yaw:number,pitch:number,r=2.4):void{
  const q=project(p,yaw,pitch); context!.beginPath(); context!.arc(q.x,q.y,r,0,Math.PI*2);
  context!.fillStyle="rgba(185,255,211,.65)";context!.fill();context!.strokeStyle="rgba(132,230,171,.8)";context!.stroke();
}
function drawMesh(now:number):void{
  if(!context||!actor)return;
  const w=actor.width,canvasHeight=actor.height;context.clearRect(0,0,w,canvasHeight);
  const t=(now-poseStarted)/1000;
  const idle=Math.sin(now/720)*.035;
  let bob=Math.sin(now/430)*1.8;
  let yaw=Math.sin(now/1900)*.16;
  let pitch=Math.sin(now/2300)*.07;
  let armL=-.08+Math.sin(now/850)*.09, armR=.08+Math.sin(now/930+1)*.08;
  let legL=0,legR=0, torsoLean=0, headTilt=0;
  if(pose==="approach"){const k=ease(clamp(t/1.7,0,1));position.x+=(target.x-position.x)*Math.min(1,.12+k*.12);position.y+=(target.y-position.y)*Math.min(1,.12+k*.12);bob=Math.sin(now/100)*2;yaw=-.18;armL=-.2;armR=.28;legL=Math.sin(now/95)*.35;legR=-legL;if(t>1.8)setPose("inspect");}
  if(pose==="inspect"){headTilt=-.32;armR=-.55;if(t>0.8)setPose("pluck");}
  if(pose==="pluck"){armR=-1.15;torsoLean=.12;if(t>.65){if(punctuation)punctuation.style.opacity="0";setPose("tada");}}
  if(pose==="tada"){armL=-1.35;armR=1.35;bob=Math.sin(t*13)*3;if(t>1.1)setPose("curtsy");}
  if(pose==="curtsy"){torsoLean=.48;headTilt=.22;armL=-.45;armR=.45;if(t>1.05)finishPerformance();}
  if(pose==="return"){const k=ease(clamp(t/1.6,0,1));position.x+=(home.x-position.x)*Math.min(1,.1+k*.12);position.y+=(home.y-position.y)*Math.min(1,.1+k*.12);legL=Math.sin(now/95)*.25;legR=-legL;if(t>1.7){position={...home};setPose("idle");}}
  const rootY=bob+idle;
  const P=(x:number,y:number,z:number):Point3=>({x,y:y+rootY,z});
  const hip=P(0,-.08,0), neck=P(0,.65,0), head=P(0,1.02+headTilt*.08,0);
  const shoulderL=P(-.27,.57,0),shoulderR=P(.27,.57,0);
  const elbowL=P(-.43+Math.sin(armL)*.1,.25+Math.cos(armL)*.12,.02), elbowR=P(.43+Math.sin(armR)*.1,.25+Math.cos(armR)*.12,.02);
  const handL=P(elbowL.x+Math.sin(armL)*.25,elbowL.y-.18+Math.cos(armL)*.12,.02),handR=P(elbowR.x+Math.sin(armR)*.25,elbowR.y-.18+Math.cos(armR)*.12,.02);
  const kneeL=P(-.14+legL*.12,-.55,0),kneeR=P(.14+legR*.12,-.55,0);
  const footL=P(-.16+legL*.12,-1.03, .06),footR=P(.16+legR*.12,-1.03,.06);
  const body=[P(-.27,.57,-.12),P(.27,.57,-.12),P(.22,-.12,-.13),P(-.22,-.12,-.13),P(-.25,.55,.12),P(.25,.55,.12),P(.2,-.12,.12),P(-.2,-.12,.12)];
  const bp=body.map(p=>project(p,yaw,pitch));
  const faces=[[0,1,2],[0,2,3],[4,6,5],[4,7,6],[0,4,5],[0,5,1],[1,5,6],[1,6,2],[2,6,7],[2,7,3],[3,7,4],[3,4,0]];
  faces.forEach((f,i)=>{const [a,b,c]=f.map(j=>bp[j]);context!.beginPath();context!.moveTo(a.x,a.y);context!.lineTo(b.x,b.y);context!.lineTo(c.x,c.y);context!.closePath();context!.fillStyle=`rgba(96,195,139,${i%3===0?.12:.035})`;context!.fill();context!.strokeStyle="rgba(164,239,190,.65)";context!.lineWidth=.85;context!.stroke();});
  drawSegment(shoulderL,elbowL,.09,yaw,pitch,now);drawSegment(elbowL,handL,.065,yaw,pitch,now);
  drawSegment(shoulderR,elbowR,.09,yaw,pitch,now);drawSegment(elbowR,handR,.065,yaw,pitch,now);
  drawSegment(hip,kneeL,.105,yaw,pitch,now);drawSegment(kneeL,footL,.075,yaw,pitch,now);
  drawSegment(hip,kneeR,.105,yaw,pitch,now);drawSegment(kneeR,footR,.075,yaw,pitch,now);
  drawSegment(neck,head,.11,yaw,pitch,now);
  const headProjection=project(head,yaw,pitch);context!.beginPath();context!.ellipse(headProjection.x,headProjection.y,13,16,0,0,Math.PI*2);context!.fillStyle="rgba(83,184,128,.12)";context!.fill();context!.strokeStyle="rgba(190,255,214,.85)";context!.lineWidth=1;context!.stroke();
  for(let i=0;i<8;i++){const a=i*Math.PI/4;context!.beginPath();context!.moveTo(headProjection.x,headProjection.y);context!.lineTo(headProjection.x+Math.cos(a)*13,headProjection.y+Math.sin(a)*16);context!.strokeStyle="rgba(153,235,183,.55)";context!.stroke();}
  const eyeY=headProjection.y-1;for(const x of [-4.5,4.5]){context!.beginPath();context!.arc(headProjection.x+x,eyeY,1.3,0,Math.PI*2);context!.fillStyle="#d5ffe3";context!.fill();}
  [hip,neck,shoulderL,shoulderR,elbowL,elbowR,handL,handR,kneeL,kneeR].forEach(p=>drawJoint(p,yaw,pitch));
  if(pose==="tada"){context!.save();context!.globalAlpha=.8;context!.strokeStyle="#c7f6d5";context!.lineWidth=1.2;context!.beginPath();context!.arc(76,72,30,-2.5,-.5);context!.stroke();context!.restore();}
  frame++;
}
function tick(now:number):void{
  if(!active||document.visibilityState!=="visible"){animationFrame=0;return;}
  const dt=lastTime?Math.min((now-lastTime)/1000,.05):0;lastTime=now;
  if(actor&&context){const dpr=Math.min(window.devicePixelRatio||1,2);const width=150,height=190;if(actor.width!==Math.round(width*dpr)||actor.height!==Math.round(height*dpr)){actor.width=Math.round(width*dpr);actor.height=Math.round(height*dpr);actor.style.width=width+"px";actor.style.height=height+"px";}context.setTransform(dpr,0,0,dpr,0,0);drawMesh(now);}
  actor!.style.left=position.x+"px";actor!.style.top=position.y+"px";
  animationFrame=requestAnimationFrame(tick);
}
function sync():void{
  if(!actor)return;
  const show=active&&document.visibilityState==="visible";
  actor.classList.toggle("is-visible",show);
  if(show&&!animationFrame){lastTime=0;animationFrame=requestAnimationFrame(tick);}
  if(!show&&animationFrame){cancelAnimationFrame(animationFrame);animationFrame=0;restorePunctuation();}
}
export function initializeLobbySprite():void{
  if(actor)return;
  actor=document.createElement("canvas");actor.className="lobby-actor";actor.setAttribute("aria-hidden","true");
  context=actor.getContext("2d");
  document.body.appendChild(actor);
  home={x:clamp(22,8,window.innerWidth-160),y:clamp(window.innerHeight-230,90,window.innerHeight-220)};
  position={...home};target={...home};
  document.addEventListener("visibilitychange",sync);
  window.addEventListener("resize",()=>{home={x:clamp(22,8,window.innerWidth-160),y:clamp(window.innerHeight-230,90,window.innerHeight-220)};});
  performanceTimer=window.setInterval(beginPerformance,26000);
}
export function setLobbySpriteLobbyActive(isActive:boolean):void{
  active=isActive;sync();
  if(!isActive){restorePunctuation();setPose("idle");position={...home};}
}
