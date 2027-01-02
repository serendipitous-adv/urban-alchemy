import { getBackgroundRadioAnalyser, getRadioState } from "./backgroundRadio";
let frame = 0; let observer: ResizeObserver | null = null; let active: HTMLCanvasElement | null = null; let bins: Uint8Array<ArrayBuffer> | null = null;
export function initializeRadioVisualizer(): void {
 const canvas = document.querySelector<HTMLCanvasElement>("#ua-radio-visualizer");
 if (!canvas) { if (frame) cancelAnimationFrame(frame); frame = 0; observer?.disconnect(); observer = null; active = null; return; }
 if (active === canvas && frame) return; if (frame) cancelAnimationFrame(frame); observer?.disconnect(); active = canvas;
 const ctx = canvas.getContext("2d"); if (!ctx) return;
 const resize = () => { const r = canvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.max(1,Math.round(r.width*d)); canvas.height = Math.max(1,Math.round(r.height*d)); ctx.setTransform(d,0,0,d,0,0); }; resize();
 if ("ResizeObserver" in window) { observer = new ResizeObserver(resize); observer.observe(canvas); }
 const draw = (time: number) => { if (active !== canvas || !canvas.isConnected) { frame = 0; return; } const w=canvas.clientWidth,h=canvas.clientHeight; ctx.clearRect(0,0,w,h); const s=getRadioState(), a=s.playing&&s.kind==="music"?getBackgroundRadioAnalyser():null;
 if (a && (!bins || bins.length !== a.frequencyBinCount)) bins = new Uint8Array(new ArrayBuffer(a.frequencyBinCount)); if (a && bins) a.getByteFrequencyData(bins);
 const energy=bins&&a?bins.reduce((v,n)=>v+n,0)/(bins.length*255):.025, x=w*.5,y=h*.53, radius=Math.min(w,h)*.16;
 const glow=ctx.createRadialGradient(x,y,2,x,y,Math.max(w,h)*.48); glow.addColorStop(0,"rgba(111,151,190,"+(.06+energy*.18)+")"); glow.addColorStop(1,"rgba(3,5,8,0)"); ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 for(let i=0;i<96;i++){const angle=i/96*Math.PI*2, sample=bins&&bins.length?bins[Math.floor(i/96*bins.length)]/255:.05+.025*Math.sin(time/900+i*.23), length=9+sample*Math.min(w,h)*.26;ctx.beginPath();ctx.moveTo(x+Math.cos(angle)*radius,y+Math.sin(angle)*radius);ctx.lineTo(x+Math.cos(angle)*(radius+length),y+Math.sin(angle)*(radius+length));ctx.strokeStyle="rgba("+Math.round(133+sample*80)+","+Math.round(163+sample*65)+","+Math.round(190+sample*55)+","+(.22+sample*.72)+")";ctx.lineWidth=1+sample*1.35;ctx.stroke();}
 for(let ring=0;ring<4;ring++){ctx.beginPath();ctx.arc(x,y,radius+ring*22+Math.sin(time/1100+ring)*2,0,Math.PI*2);ctx.strokeStyle="rgba(155,183,210,"+(.055+energy*.055)+")";ctx.lineWidth=1;ctx.stroke();} frame=requestAnimationFrame(draw); }; frame=requestAnimationFrame(draw);
}