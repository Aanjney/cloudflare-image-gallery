import { RESET_CSS } from '../shared/styles';
import { FONT_CSS } from './fonts';
import { TONE_CSS } from './stocks';

/** Film perforations, as a background that repeats along x. */
const HOLE_ROW = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='22' height='18'%3E%3Crect x='5' y='4' width='12' height='10' rx='2.5' fill='%23fff'/%3E%3C/svg%3E")`;

export function buildGalleryStyles(): string {
  return `<style>
${FONT_CSS}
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
html{-webkit-text-size-adjust:100%;background:var(--film)}
body{font:600 1rem/1.35 'Anek Latin','Text Fallback',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;touch-action:manipulation}
a{color:inherit;text-underline-offset:.2em}
img,svg{display:block}
[data-tone]{background:var(--paper);color:var(--ink)}
::selection{background:var(--edge);color:#000}
:focus-visible{outline:3px solid currentColor;outline-offset:3px}
/* These sit on the paper colour they are lettered in, or on black film. */
.shutter,.plate-nav button,.carousel-close,.end-mail button{outline-color:var(--ink)}
.dock a,.dock button{outline-color:var(--edge)}
main:focus{outline:0}
.defs{position:absolute}
.icon{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.skip-link{position:absolute;top:-10rem;left:1rem;z-index:20;padding:.7rem 1rem;background:#000;color:#fff}
.skip-link:focus{top:1rem}

.hero{position:relative;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;overflow:hidden;padding-top:env(safe-area-inset-top)}
.top{display:flex;justify-content:space-between;gap:1rem;padding:1rem var(--pad)}
.top-links{display:flex;gap:1.5rem}
.top a{padding:.7rem 0;margin:-.7rem 0}
h1,h2,.place b,.plate-place{font-family:var(--display);font-weight:400;letter-spacing:-.015em}
h1{font-size:min(11.7vw,34svh);line-height:.86;white-space:nowrap;padding:0 var(--pad);margin:auto 0 0}
h1 .tall{display:none}
.hero-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:1rem 2rem;padding:clamp(1rem,2.5vw,2rem) var(--pad)}
.tally{font-size:clamp(1.05rem,1.7vw,1.5rem);line-height:1.25;min-height:2.5em;max-width:30ch;text-wrap:balance}
.shutter{display:flex;align-items:center;gap:.8rem;padding:.55rem 1.4rem .55rem .55rem;border-radius:99px;background:var(--ink);color:var(--paper);font-size:1.1rem}
.shutter i{width:40px;height:40px;border-radius:50%;background:#e8321f;border:4px solid var(--paper);transition:scale .15s}
.shutter:active i{scale:.8}

.reel{--frame:clamp(118px,min(16vw,25svh),230px);position:relative;margin:auto 0 clamp(88px,13svh,120px);height:calc(var(--frame) + 52px)}
.strip{position:absolute;right:0;top:0;display:flex;gap:10px;padding:26px 10px 26px 0;background:${HOLE_ROW} 0 4px/22px 18px repeat-x,${HOLE_ROW} 0 calc(100% - 4px)/22px 18px repeat-x,var(--film);width:max-content;min-width:100%;min-height:100%}
.strip img{height:var(--frame);width:calc(var(--frame)*1.5);object-fit:cover;background:#222}
.developer{position:absolute;left:0;top:26px;bottom:26px;width:clamp(150px,34vw,560px);backdrop-filter:invert(1) sepia(.55) saturate(1.7);-webkit-backdrop-filter:invert(1) sepia(.55) saturate(1.7);border-right:3px solid var(--edge)}
.can{width:100px;aspect-ratio:2/3;overflow:visible}
.can text{font:26px var(--display);text-anchor:middle;fill:var(--can)}
.reel .can{position:absolute;left:calc(var(--pad)*-.4);top:50%;height:calc(100% + 56px);width:auto;translate:0 -50%;rotate:0deg}

.roll{position:relative;overflow:clip;padding-bottom:clamp(3rem,8vw,7rem)}
.roll::before{content:'';display:block;height:26px;background:${HOLE_ROW} 0 4px/22px 18px repeat-x,var(--film)}
.roll-head{padding:clamp(2.5rem,7vw,6rem) var(--pad) clamp(1.2rem,2.5vw,2.2rem)}
.roll-head h2{font-size:clamp(2.6rem,calc(150vw/var(--len)),17rem);line-height:.95;overflow-wrap:anywhere}
.roll-info{display:flex;align-items:center;gap:1.1rem;margin-top:clamp(.8rem,2vw,1.6rem);font-size:clamp(1rem,1.5vw,1.35rem)}
.roll-info .can{width:52px;flex:none}
.roll-info p{max-width:52ch;text-wrap:pretty}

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
.place{--ar:.86;flex:calc(var(--ar)*100) 1 min(100%,calc(var(--ar)*var(--row)));min-width:0;container-type:inline-size;display:flex}
.place div{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:space-between;background:var(--ink);color:var(--paper);padding:max(12px,6cqi);margin-bottom:1.65rem}
.place b{font-size:min(28cqi,calc(138cqi/var(--len)));line-height:.95;margin:0 0 .08em -.02em}
@media(max-width:640px){.place{flex-basis:100%}.place div{margin:0;gap:1rem}}
.message{padding:22vh var(--pad);background:var(--film);color:#fff;font-size:1.25rem;text-align:center}

.dock{position:fixed;z-index:5;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));translate:-50% 0;display:flex;align-items:center;gap:4px;max-width:calc(100vw - 20px);padding:22px 10px;color:#fff;border-radius:5px;background:${HOLE_ROW} 0 2px/22px 18px repeat-x,${HOLE_ROW} 0 calc(100% - 2px)/22px 18px repeat-x,var(--film);box-shadow:0 8px 30px #0007}
.dock-rolls{display:flex;overflow-x:auto;scrollbar-width:none}
.dock-rolls a{flex:none;display:grid;place-items:center;width:38px;height:48px;background:none}
.dock-rolls .can{width:24px;transition:translate .3s var(--out),scale .3s var(--out);opacity:.75}
.dock-rolls a[aria-current] .can{scale:1.3;opacity:1}
.dock button{display:flex;align-items:center;justify-content:center;gap:.5rem;min-width:44px;height:48px;padding:0 .6rem;white-space:nowrap;border-radius:3px}
.dock button[aria-pressed=true]{background:var(--edge);color:#000}
.dock-count{min-width:2.4ch;padding-right:.3rem;text-align:right;color:var(--edge);font-variant-numeric:tabular-nums}
@media(max-aspect-ratio:4/5){
  h1{font-size:min(14.6vw,17svh)}
  h1 .tall{display:inline}
  h1 .wide{display:none}
  .reel{--frame:clamp(118px,21svh,300px)}
  .developer{width:62vw}
  .reel .can{height:calc(100% + 24px);left:-34px}
}
[data-theme=light] #themeToggle .icon{fill:#ffd23f}
@media(max-width:640px){#sheetToggle span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}}

/* Contact sheet: the same frames, small and negative. */
.sheet .roll{--paper:#0b0b0b;--ink:#ffb469;padding-bottom:1.5rem}
.sheet .roll-head{padding:1rem var(--pad) .6rem;display:flex;align-items:baseline;gap:1rem}
.sheet .roll-head h2{font-size:1.7rem;flex:none;max-width:50%}
.sheet .roll-info{margin:0;font-size:1rem}
.sheet .roll-info .can,.sheet .place,.sheet .cap span+span{display:none}
.sheet .wall{--row:clamp(74px,9.5vw,132px);gap:8px 4px}
.sheet .cap{font-size:.8rem;padding-top:.2rem}
.loupe{position:fixed;z-index:4;left:0;top:0;width:240px;height:240px;margin:-120px 0 0 -120px;border-radius:50%;overflow:hidden;pointer-events:none;visibility:hidden;background:#111;box-shadow:0 0 0 7px #1b1b1b,0 0 0 9px #777,0 18px 50px #000b}
.loupe.on{visibility:visible}
.loupe img{position:absolute;left:0;top:0;max-width:none;transform-origin:0 0}
.sheet .shot img{filter:invert(1) sepia(.55) saturate(1.7)}
@media(hover:hover) and (pointer:fine){.sheet .frame{cursor:none}}
/* Touch screens have no loupe, so frames turn positive as they cross the middle of the screen. */
@media(hover:none){.sheet .frame.lit .shot img{filter:none}}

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

.end{padding:clamp(4rem,12vw,10rem) var(--pad) 150px;position:relative}
.end::before{content:'';position:absolute;inset:0 0 auto;height:26px;background:${HOLE_ROW} 0 4px/22px 18px repeat-x,var(--film)}
.end h2{font-size:min(13vw,15rem);line-height:.95}
.end-mail{display:flex;flex-wrap:wrap;align-items:center;gap:1rem 1.5rem;margin:clamp(1.5rem,4vw,3rem) 0;font-size:clamp(1.15rem,2.4vw,2rem)}
.end-mail button{padding:.65rem 1.2rem;font-size:1rem;background:var(--ink);color:var(--paper);border-radius:99px}

@media(hover:hover){
  .top a:hover{text-decoration-thickness:3px}
  .dock button:hover:not([aria-pressed=true]){background:#2c2c2c}
}

@media(prefers-reduced-motion:no-preference){
  html{scroll-behavior:smooth}
  .strip{animation:load 1.5s var(--out) backwards}
  .reel .can{animation:seat .9s var(--out) backwards}
  @keyframes load{from{translate:-55vw 0}}
  @keyframes seat{from{translate:-120% -50%;rotate:-25deg}}
  .shot img{transition:opacity .25s}
  /* The orange film base clears off the photo. Opacity only: animating a filter here made fast scrolling stutter. */
  .shot::after{content:'';position:absolute;inset:0;background:#d9742b;opacity:0;pointer-events:none}
  .frame.loaded.seen .shot::after{animation:develop .8s ease-out}
  @keyframes develop{from{opacity:1}}
  .stage::after{transition:scale .5s}
  .carousel[aria-busy=true] .stage::after{transition:scale 4s var(--out)}
  .carousel.flash::after{content:'';position:absolute;inset:0;background:#fff;pointer-events:none;animation:flash .5s ease-out forwards}
  @keyframes flash{to{opacity:0}}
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
    .strip{animation:load 1.5s var(--out) backwards,pull linear both;animation-timeline:auto,scroll(root);animation-range:normal,0 100svh}
    @keyframes pull{from{transform:none}to{transform:translateX(min(45vw,420px))}}
    .strip{min-width:calc(100% + min(45vw,420px))}
    body:not(.sheet) .roll-head h2{animation:slide linear both;animation-timeline:view()}
    @keyframes slide{from{transform:translateX(14vw)}55%,to{transform:none}}
  }
}
</style>`;
}
