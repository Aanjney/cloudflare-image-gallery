import { RESET_CSS } from '../shared/styles';
import { FONT_CSS, TITLE_FONT_CSS } from './fonts';
import { TONE_CSS } from './stocks';

/** Film perforations, as a background that repeats along x. */
const HOLE_ROW = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='18'%3E%3Crect x='5' y='4' width='12' height='10' rx='2.5' fill='%23fff'/%3E%3C/svg%3E")`;

export function buildGalleryStyles(): string {
  return `<style>
${FONT_CSS}
${TITLE_FONT_CSS}
${RESET_CSS}
${TONE_CSS}
:root{
  --film:#0b0b0b;--edge:#ff9d3c;
  --display:Shrikhand,'Display Fallback',Georgia,serif;
  --pad:clamp(14px,2.8vw,44px);--gap:clamp(8px,1.1vw,16px);--row:clamp(236px,23vw,400px);
  --out:cubic-bezier(.16,1,.3,1);
  color-scheme:light;
}
[data-theme=dark]{color-scheme:dark}
/* The padding keeps whatever gets focus clear of the dock. */
html{-webkit-text-size-adjust:100%;background:var(--film);scroll-padding-bottom:calc(124px + env(safe-area-inset-bottom))}
body{font:600 1rem/1.35 'Anek Latin','Text Fallback',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;touch-action:manipulation}
a{color:inherit;text-underline-offset:.2em}
img,svg{display:block}
[data-tone]{background:var(--paper);color:var(--ink)}
::selection{background:var(--edge);color:#000}
:focus-visible{outline:3px solid currentColor;outline-offset:3px}
.by-pointer :focus-visible{outline:0}
/* These sit on the paper colour they are lettered in, or on black film. */
.plate-nav button,.carousel-close{outline-color:var(--ink)}
.dock a,.dock button,.mail a,.mail button{outline-color:var(--edge)}
main:focus{outline:0}
/* Until the photos arrive, this keeps the camera at the end far enough away that browsers don't fetch it. */
main[aria-busy=true]{min-height:400vh}
.icon{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.skip-link{position:absolute;top:-10rem;left:1rem;z-index:20;padding:.7rem 1rem;background:#000;color:#fff}
.skip-link:focus{top:1rem}

.hero{position:relative;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;overflow:hidden;padding-top:env(safe-area-inset-top)}
h1,h2,.plate-place{font-family:var(--display);font-weight:400;letter-spacing:-.015em}
h1{font-family:'Shrikhand Title',var(--display);font-size:min(11.7vw,34svh);line-height:.86;white-space:nowrap;padding:clamp(1.5rem,4svh,3rem) var(--pad) 0;margin:auto 0}
h1 .tall{display:none}
.reel{--frame:clamp(150px,min(21vw,33svh),330px);position:relative;margin:clamp(1.5rem,4svh,3rem) 0 clamp(96px,13svh,124px);height:calc(var(--frame) + 52px)}
/* Two frames wait off the left edge, so a new photo has time to load before it is pulled into view. */
.strip{position:absolute;left:calc(var(--step,460px)*-2);top:0;display:flex;gap:calc(var(--step,460px) - var(--frame)*1.5);padding:26px 0;background:${HOLE_ROW} 0 4px/22px 18px repeat-x,${HOLE_ROW} 0 calc(100% - 4px)/22px 18px repeat-x,var(--film);width:max-content;min-width:calc(100% + var(--step,460px)*2);height:100%;will-change:transform;cursor:pointer}
.strip img{flex:none;height:var(--frame);width:calc(var(--frame)*1.5);object-fit:cover;background:#222}
.developer{position:absolute;left:0;top:26px;bottom:26px;width:clamp(150px,34vw,560px);backdrop-filter:invert(1) sepia(.55) saturate(1.7);-webkit-backdrop-filter:invert(1) sepia(.55) saturate(1.7);border-right:3px solid var(--edge);pointer-events:none}
.cartridge{position:absolute;left:0;top:50%;height:126%;translate:-12% -50%;filter:drop-shadow(6px 4px 10px #0008)}
.cartridge img{display:block;height:100%;width:auto}
.film-toggle{position:absolute;left:54%;top:55%;width:60px;translate:-50% -50%;border-radius:50%;background:#0b0b0b;fill:#fff;opacity:0;transition:opacity .15s}
.film-pause,.paused .film-play{display:inline}
.film-play,.paused .film-pause{display:none}
.cartridge.paused .film-toggle,:root:not(.by-pointer) .cartridge:focus-visible .film-toggle{opacity:1}

.roll{position:relative;overflow:clip;padding-bottom:clamp(3rem,8vw,7rem)}
.roll::before{content:'';display:block;height:26px;background:${HOLE_ROW} 0 4px/22px 18px repeat-x,var(--film)}
.roll-head{--roll:clamp(76px,13vw,230px);display:flex;align-items:center;gap:clamp(.8rem,2vw,2rem);padding:clamp(2.2rem,5vw,4.5rem) var(--pad) clamp(1.2rem,2.5vw,2.2rem)}
.roll-head .can{width:auto;height:var(--roll);flex:none;filter:drop-shadow(0 6px 8px #0006)}
.roll-head h2{flex:1;min-width:0;font-size:clamp(2rem,calc(112vw/var(--len)),15rem);line-height:.95;overflow-wrap:anywhere}
.roll-open{display:grid;place-items:center;flex:none;width:76px;height:56px;border:2px solid currentColor;border-radius:4px;margin-left:auto;position:relative;z-index:1}
.roll-open .icon{width:46px;height:28px}
.solid{fill:currentColor}

/* Justified rows without layout script: each frame grows in step with its aspect ratio.
   Times 100, because factors that sum to less than 1 leave part of the row empty. */
.wall{display:flex;flex-wrap:wrap;gap:clamp(14px,1.6vw,24px) var(--gap);padding:0 var(--pad)}
.wall::after{content:'';flex:100000 0 0}
.frame{--w:calc(var(--ar)*var(--row));flex:calc(var(--ar)*100) 1 min(100%,var(--w));min-width:0;text-align:left;display:block}
.shot{position:relative;display:block;aspect-ratio:var(--ar);overflow:clip;background:var(--ph,#222)}
.shot img{width:100%;height:100%;object-fit:cover;opacity:0}
.frame.loaded img{opacity:1}
.cap{display:flex;justify-content:space-between;gap:.75rem;padding-top:.45rem;font-size:.95rem;line-height:1.25}
.cap span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.message{padding:22vh var(--pad);background:var(--film);color:#fff;font-size:1.25rem;text-align:center}

.dock{position:fixed;z-index:5;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));translate:-50% 0;display:flex;align-items:center;gap:4px;max-width:calc(100vw - 20px);padding:22px 10px;color:#fff;border-radius:5px;background:${HOLE_ROW} 0 2px/22px 18px repeat-x,${HOLE_ROW} 0 calc(100% - 2px)/22px 18px repeat-x,var(--film);box-shadow:0 8px 30px #0007}
.dock-rolls{display:flex;overflow-x:auto;scrollbar-width:none}
.dock-rolls a{flex:none;display:grid;place-items:center;width:38px;height:48px;background:none}
/* The Kodak rolls are all yellow, so each one stands on its chapter's colour. */
.dock-rolls .can{box-sizing:border-box;width:30px;height:42px;padding:3px;object-fit:contain;background:var(--can);border-radius:3px;transition:translate .3s var(--out);opacity:.75}
.dock-rolls a[aria-current] .can{opacity:1;box-shadow:0 0 0 1px var(--film),0 0 0 3px #fff}
.dock button{display:flex;align-items:center;justify-content:center;gap:.5rem;min-width:44px;height:48px;padding:0 .6rem;white-space:nowrap;border-radius:3px}
.dock button[aria-pressed=true]{background:var(--edge);color:#000}
.dock-count{min-width:2.4ch;padding-right:.3rem;text-align:right;color:var(--edge);font-variant-numeric:tabular-nums}
@media(max-aspect-ratio:4/5){
  h1{font-size:min(14.6vw,17svh)}
  h1 .tall{display:inline}
  h1 .wide{display:none}
  .reel{--frame:clamp(130px,25svh,340px)}
  .developer{width:62vw}
  .cartridge{height:104%}
}
[data-theme=light] #themeToggle .icon{fill:#ffd23f}
@media(max-width:640px){
  html{scroll-padding-bottom:0}
  .roll-open{width:52px;height:44px}
  .roll-open .icon{width:34px}
  .dock-rolls a{width:34px}
  .dock-count{display:none}
  /* On phones the controls are part of the footer and leave the photos alone. */
  body{position:relative}
  .dock{position:absolute;box-shadow:none}
  .hero{min-height:70svh}
  .reel{--frame:clamp(84px,12svh,112px);margin-bottom:2.2rem}
  /* The roll and the button take about 160px of the row. */
  .roll-head h2{font-size:clamp(1.5rem,calc((100vw - 160px)/(var(--len)*.62)),2.8rem)}
}
.dock-rolls{min-width:0}
.mail{display:none;position:fixed;inset:auto auto calc(118px + env(safe-area-inset-bottom)) 50%;translate:-50% 0;border:0;padding:6px;gap:2px;background:var(--film);color:#fff;border-radius:5px;box-shadow:0 8px 30px #0007}
.mail:popover-open{display:flex}
.mail a,.mail button{display:flex;align-items:center;gap:.6rem;height:48px;padding:0 1rem;white-space:nowrap;text-decoration:none;border-radius:3px}

/* Contact sheet: the whole page in negative with small frames, on a light table in light mode. */
.sheet [data-tone]{--paper:#f3f1ea;--ink:#1b1713}
[data-theme=dark] .sheet [data-tone]{--paper:#0b0b0b;--ink:#ffb469}
.sheet .developer{width:100%;border:0}
.sheet .print{background:#0b0b0b;color:#ffb469}
.sheet .roll{padding-bottom:1.5rem}
.sheet .roll-head{padding:1rem var(--pad) .6rem;align-items:baseline;gap:1rem}
.sheet .roll-head h2{font-size:1.7rem;flex:none;max-width:50%}
.sheet .roll-head .can,.sheet .roll-open,.sheet .cap span+span{display:none}
.sheet .wall{--row:clamp(74px,9.5vw,132px);gap:8px 4px}
.sheet .cap{font-size:.8rem;padding-top:.2rem}
.loupe{position:fixed;z-index:4;left:0;top:0;width:240px;height:240px;margin:-120px 0 0 -120px;border-radius:50%;overflow:hidden;pointer-events:none;visibility:hidden;background:#111;box-shadow:0 0 0 7px #1b1b1b,0 0 0 9px #777,0 18px 50px #000b}
.loupe.on{visibility:visible}
.loupe img{position:absolute;left:0;top:0;max-width:none;transform-origin:0 0}
.sheet .frame .shot img,.sheet .print .shot img{filter:invert(1) sepia(.55) saturate(1.7)}
@media(hover:hover) and (pointer:fine){.sheet .frame{cursor:none}}

.carousel{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;border:0;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);overflow:hidden;touch-action:pan-y pinch-zoom;overscroll-behavior:contain}
.carousel[open]{display:grid;grid-template-rows:minmax(0,1fr) auto}
.carousel::backdrop{background:#000}
.stage{position:relative;display:grid;place-items:center;min-height:0;padding:clamp(56px,5vw,64px) var(--pad) 0}
.stage img{width:var(--fit);max-width:100%;aspect-ratio:var(--ar);background:var(--ph);object-fit:cover}
.carousel{--fit:calc((100svh - 220px)*var(--ar))}
.stage::after{content:'';position:absolute;left:var(--pad);right:var(--pad);bottom:-10px;height:3px;background:currentColor;transform-origin:0 0;scale:0 1}
.carousel[aria-busy=true] .stage::after{scale:.4 1}
.plate{display:grid;grid-template-columns:minmax(0,1fr) auto auto;align-items:end;gap:.2rem 2rem;padding:1.6rem var(--pad) 1.4rem;min-height:150px}
.plate-place{grid-row:1/3;font-size:clamp(2.2rem,min(7vw,130vw/var(--len)),5.5rem);line-height:.95;overflow-wrap:anywhere}
.plate-details{grid-column:2;text-align:right;white-space:pre-line}
.plate-count{grid-column:2;text-align:right;font-variant-numeric:tabular-nums}
.plate-nav{grid-column:3;grid-row:1/3;display:flex;gap:8px}
.plate-nav button,.carousel-close{display:grid;place-items:center;width:52px;height:52px;background:var(--ink);color:var(--paper);border-radius:50%}
.carousel-close{position:absolute;top:calc(8px + env(safe-area-inset-top));right:var(--pad);width:44px;height:44px}
@media(max-width:640px){
  .carousel{--fit:calc((100svh - 290px)*var(--ar))}
  .plate{grid-template-columns:minmax(0,1fr) auto;min-height:212px;align-content:end;gap:.3rem 1rem}
  .plate-place{grid-row:auto;grid-column:1/3}
  .plate-details,.plate-count{grid-column:1;text-align:left}
  .plate-nav{grid-column:2;grid-row:2/4}
}

/* The last thing on the page is a camera that prints your photos onto the table around it. */
.end{position:relative;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:1fr auto auto;justify-items:center;min-height:max(100svh,640px);padding-top:60px;overflow:clip}
.end::before{content:'';position:absolute;inset:0 0 auto;height:26px;background:${HOLE_ROW} 0 4px/22px 18px repeat-x,var(--film)}
/* The strip covers the bottom of the photo, where the arms are cut off. */
.camera{grid-row:2;position:relative;z-index:2;--cam:clamp(300px,min(46vw,68svh),680px);width:var(--cam);margin-bottom:calc(var(--cam)*-.08)}
.camera img{display:block;width:100%;height:auto}
.camera:active{translate:0 3px}
/* The lens opens when you reach for the camera. */
.cam-lens{position:absolute;left:47.1%;top:46.2%;width:8%;height:13.4%;border-radius:24%/28%;background:radial-gradient(circle at 38% 32%,#8a93c8,#2a2450 22%,#07060c 60%);opacity:0;transition:opacity .15s}
.camera:focus-visible .cam-lens,.snap .cam-lens{opacity:1}
.cam-flash{position:absolute;left:58.9%;top:26.6%;width:10.3%;height:6.8%;border-radius:3px;background:#fff;opacity:0}
.end-strip{grid-row:3;position:relative;z-index:3;justify-self:stretch;display:grid;justify-items:center;padding:42px var(--pad) calc(122px + env(safe-area-inset-bottom));background:${HOLE_ROW} 0 4px/22px 18px repeat-x,var(--film);color:#fff}
.hint{color:var(--edge);font-variant-numeric:tabular-nums}
.end-legal{display:flex;gap:1.5rem;margin-top:.9rem}
.unseen{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.table{position:absolute;inset:44px 0 250px}
.print{--p:clamp(132px,16vw,236px);position:absolute;left:calc(var(--x)*1%);top:calc(var(--y)*1%);width:calc(var(--p)*var(--k));translate:-50% -50%;rotate:calc(var(--r)*1deg);padding:8px 8px 0;background:#fdfcf7;color:#222;font-size:.85rem;text-align:left;box-shadow:0 1px 2px #0005,0 8px 18px #0003}
.print .shot img{opacity:1}
.print b{display:block;padding:.35rem 0 .4rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.print:hover,.print:focus-visible{z-index:1}
@media(max-aspect-ratio:4/5){.table{bottom:calc(250px + min(46vw,360px))}.camera{--cam:clamp(400px,80vw,680px)}.print{--p:clamp(132px,27vw,236px)}}

@media(hover:hover){
  .mail a:hover,.mail button:hover{background:#2c2c2c}
  .roll-open:hover{background:var(--ink);color:var(--paper)}
  .cartridge:hover .film-toggle{opacity:1}
  .camera:hover .cam-lens{opacity:1}
  .dock button:hover:not([aria-pressed=true]){background:#2c2c2c}
}

@media(prefers-reduced-motion:no-preference){
  html{scroll-behavior:smooth}
  .strip{animation:load 1.5s var(--out) backwards}
  .cartridge{animation:seat .9s var(--out) backwards}
  @keyframes load{from{translate:-60vw 0}}
  @keyframes seat{from{translate:-120% -50%;rotate:-25deg}}
  .shot img{transition:opacity .25s}
  /* The orange film base clears off the photo. Opacity only: animating a filter here made fast scrolling stutter. */
  .shot::after{content:'';position:absolute;inset:0;background:#d9742b;opacity:0;pointer-events:none}
  .frame.loaded.seen .shot::after{animation:develop .8s ease-out}
  @keyframes develop{from{opacity:1}to{opacity:0}}
  .stage::after{transition:scale .5s}
  .carousel[aria-busy=true] .stage::after{transition:scale 4s var(--out)}
  .snap .cam-lens{animation:blink .38s}
  @keyframes blink{35%,60%{opacity:0}}
  .snap .cam-flash{animation:fire .4s}
  @keyframes fire{25%{opacity:1;box-shadow:0 0 40px 18px #fff}}
  .end::after{content:'';position:absolute;inset:0;z-index:3;background:#fff;opacity:0;pointer-events:none}
  .end.flash::after{animation:flash .42s ease-out}
  @keyframes flash{12%{opacity:.8}}
  .winding .camera{animation:wind .09s linear infinite}
  @keyframes wind{50%{translate:0 1px}}
  .print{transition:rotate .3s var(--out),scale .3s var(--out)}
  .print:hover{rotate:0deg;scale:1.05}
  .print.fresh{animation:drop .6s var(--out) backwards}
  @keyframes drop{from{opacity:0;scale:.35;rotate:0deg;translate:calc(-50% + var(--dx)) calc(-50% + var(--dy))}}
  .print .shot::after{background:#f4efe2}
  .print.fresh .shot::after{animation:develop 1.8s .2s ease-in both}
  ::view-transition-group(*){animation-duration:.36s;animation-timing-function:var(--out)}
  .dark-switch::view-transition-old(root){animation:none}
  .dark-switch::view-transition-new(root){animation:iris .45s ease-in-out}
  @keyframes iris{from{clip-path:circle(0 at var(--x) var(--y))}to{clip-path:circle(150vmax at var(--x) var(--y))}}
  @media(hover:hover){
    .shot{transition:scale .35s var(--out),rotate .35s var(--out)}
    body:not(.sheet) .frame:hover .shot{scale:.975;rotate:-.6deg}
    .dock-rolls a:hover .can{translate:0 -4px;opacity:1}
  }
  /* Scroll-driven, transform-only motion runs off the main thread. Other browsers show it at rest. */
  @supports(animation-timeline:view()){
    /* On phones the name fills the row, so it has no room to slide. */
    @media(min-width:641px){body:not(.sheet) .roll-head h2{animation:slide linear both;animation-timeline:view()}}
    @keyframes slide{from{transform:translateX(5vw)}55%,to{transform:none}}
  }
}
</style>`;
}
