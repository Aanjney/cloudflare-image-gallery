import { FONT_CSS } from '../gallery/fonts';
import { TONE_CSS } from '../gallery/stocks';
import { HOLE_ROW, RESET_CSS } from '../shared/styles';

const PERFORATED = `${HOLE_ROW} 0 4px/22px 18px repeat-x,${HOLE_ROW} 0 calc(100% - 4px)/22px 18px repeat-x,var(--film)`;

/** One tile of film. The holes stretch a little, so none is cut where two tiles meet. */
const FRAME_HOLES = PERFORATED.replaceAll('repeat-x', 'round no-repeat');

export function buildAdminStyles(): string {
  return `<style>
${FONT_CSS}
${RESET_CSS}
${TONE_CSS}
:root{
  --film:#0b0b0b;--edge:#ff9d3c;
  --display:Shrikhand,'Display Fallback',Georgia,serif;
  --pad:clamp(14px,2.8vw,44px);--out:cubic-bezier(.16,1,.3,1);
  color-scheme:light;
}
[data-theme=dark]{color-scheme:dark}
[hidden]{display:none!important}
html{-webkit-text-size-adjust:100%;background:var(--film);scroll-padding-top:12px}
body{font:600 1rem/1.35 'Anek Latin','Text Fallback',system-ui,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}
button,input{font:inherit;color:inherit}
button{background:none;border:0;cursor:pointer;touch-action:manipulation}
button:disabled{cursor:default}
a{color:inherit}
img,svg{display:block}
[data-tone]{background:var(--paper);color:var(--ink)}
::selection{background:var(--edge);color:#000}
:focus-visible{outline:3px solid currentColor;outline-offset:3px}
.by-pointer :focus-visible{outline:0}
.icon{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
h1,.roll-head h2{font-family:var(--display);font-weight:400;letter-spacing:-.015em;line-height:.95}

.bench{padding:calc(env(safe-area-inset-top) + clamp(1rem,2.5vw,2.2rem)) 0 clamp(1.8rem,3.5vw,3.2rem)}
.bench-head{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:0 var(--pad)}
h1{font-size:min(11.8vw,max(2.9rem,9vw),8rem);white-space:nowrap}
.tools{display:flex;gap:4px;align-self:flex-start}
.tools>*{display:grid;place-items:center;width:48px;height:48px;border-radius:4px}
.tools .icon{width:26px;height:26px}
[data-theme=light] #themeToggle .icon{fill:#fff3b8}

/* Loaded photos come out of the canister as one strip of film. */
.film{--fh:clamp(132px,15vw,216px);display:flex;align-items:flex-start;margin-top:clamp(1.4rem,3vw,2.6rem)}
.cartridge{position:relative;z-index:2;flex:none;height:calc((var(--fh) + 52px)*1.2);width:auto;margin:calc((var(--fh) + 52px)*-.1) -10px 0 -14px;filter:drop-shadow(6px 4px 10px #0008);pointer-events:none}
.film-frames{flex:1;min-width:0;display:flex;flex-wrap:wrap;row-gap:14px}
.film.loaded{--fh:clamp(108px,9.6vw,150px)}
.film-frames::before{content:'';flex:none;width:22px;height:calc(var(--fh) + 52px);background:${PERFORATED}}
.film-frames::after{content:'';flex:100000 1 0;height:calc(var(--fh) + 52px);background:${PERFORATED}}
.add,.tile-film{padding:26px 4px;height:calc(var(--fh) + 52px);background:${FRAME_HOLES}}
.add{position:relative;flex:none;width:calc(var(--fh)*1.5 + 8px);color:#fff}
.add::before{content:'';position:absolute;inset:26px 4px;background:#33200f}
.add>*{position:relative}
.add .icon{width:44px;height:44px;margin:0 auto .5rem}
.add span{display:block}
.dragging .add::before{background:var(--edge)}
.dragging .add{color:#000}
.queue-item{flex:calc(var(--ar)*100) 0 calc(var(--ar)*var(--fh) + 8px);max-width:calc(var(--ar)*var(--fh)*1.25 + 8px);background:none;color:inherit}
/* The shadow closes the hairline that fractional widths leave between tiles. */
.film-frames::before,.add,.tile-film{box-shadow:1px 0 var(--film)}
.tile-film{position:relative}
/* Room for the message below. */
.queue-item[data-status=Error]{min-width:190px}
.pick{position:relative;display:block;width:100%;height:100%;overflow:clip;background:#222}
.pick img{width:100%;height:100%;object-fit:cover;font-size:.8rem;color:#fff}
.pick::after{content:'';position:absolute;inset:0;border:0 solid var(--edge)}
.pick[aria-pressed=true]::after{border-width:5px}
.picking .pick[aria-pressed=false] img{opacity:.4}
.pick:focus-visible{outline-color:var(--edge);outline-offset:-3px}
.status-badge{position:absolute;left:0;bottom:0;padding:.2rem .6rem;background:var(--film);color:#fff;font-size:.9rem}
[data-status=Error] .status-badge{background:#ffd9d3;color:#8d1206}
[data-status=Done] .pick img{opacity:.5}
[data-status=Uploading] .pick::after{border:0;background:var(--edge);mix-blend-mode:multiply;transform-origin:100% 0;transform:scaleX(calc(1 - var(--sent,0)))}
.remove{position:absolute;right:0;top:22px;display:grid;place-items:center;width:44px;height:44px;color:#fff}
.remove .icon{width:28px;height:28px;padding:7px;border-radius:50%;background:var(--film);stroke-width:3}
.remove:focus-visible{outline-color:var(--edge);outline-offset:-3px}
.tile-caption{display:flex;align-items:center;gap:.4rem;margin:.4rem 4px 0;color:var(--bench-ink)}
.tile-caption span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tile-caption .can{height:26px;width:auto}
.error-text:empty{display:none}
.queue-item .error-text{margin:.3rem 4px 0;color:var(--bench-ink);font-size:.9rem}

.upload-state{padding:0 var(--pad)}
.progress{display:flex;align-items:center;gap:1rem;margin-top:1.2rem;font-variant-numeric:tabular-nums}
.progress-track{flex:1;height:12px;border-radius:2px;background:color-mix(in srgb,var(--ink) 20%,transparent);overflow:clip}
.progress-fill{height:100%;background:var(--ink);transform:scaleX(0);transform-origin:0 0}
.upload-state p{margin-top:.6rem;overflow-wrap:anywhere}
.upload-state p:empty{display:none}

.queue-panel{padding:1.6rem var(--pad) 0}
.queue-target{display:flex;align-items:center;gap:1rem;min-height:48px;margin-bottom:.8rem}
.queue-target h2{font-size:1.35rem;outline:0}
.details{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.2rem clamp(.8rem,1.6vw,1.4rem)}
.field label{display:block}
.field label span{display:block;margin-bottom:.35rem}
.field input{width:100%;height:52px;padding:0 .9rem;border:2px solid transparent;border-radius:4px;background:color-mix(in srgb,var(--ink) 13%,transparent);font-size:1.1rem}
.field input::placeholder,.search input::placeholder{color:inherit;opacity:.72}
.field input:focus{outline:0;border-color:currentColor}
.field input:read-only{opacity:.6}
.field.filmStock{grid-column:1/-1;display:flex;align-items:flex-end;gap:1.2rem}
.field.filmStock label{flex:1;min-width:0}
.cans{display:flex;gap:14px}
.cans button{flex:none;padding:7px 9px;border-radius:4px;background:var(--can)}
.cans .can{height:66px;width:auto}
.cans button:focus-visible{outline-offset:2px;outline-color:var(--bench-ink)}
.cans button[aria-pressed=true]{box-shadow:0 0 0 3px var(--bench-paper),0 0 0 6px var(--bench-ink)}
.cans button:disabled{opacity:.5}
/* The roll tiles carry their own colours, so the ring needs the ones around them. */
.bench,.editor-side{--bench-paper:var(--paper);--bench-ink:var(--ink)}
.finder{--bench-paper:var(--film);--bench-ink:#fff}

.actions{display:flex;align-items:center;gap:.6rem;margin-top:1.6rem}
.primary{height:56px;padding:0 1.8rem;border-radius:4px;background:var(--ink,#fff);color:var(--paper,#000);font-size:1.15rem}
.primary:disabled{opacity:.5}
.quiet{height:48px;padding:0 .9rem;border-radius:4px;text-decoration:underline;text-underline-offset:.25em}
.square{display:grid;place-items:center;width:56px;height:56px;border:2px solid currentColor;border-radius:4px}
.square:disabled{opacity:.5}
.square.copied{background:var(--ink);color:var(--paper)}

.finder{display:flex;align-items:center;gap:clamp(.8rem,2vw,1.6rem);padding:34px var(--pad);background:${PERFORATED}}
.search{flex:1;min-width:0;display:flex;align-items:center;gap:.7rem;height:56px;padding:0 1rem;border-radius:4px;background:#2a2a2a}
.search:focus-within{box-shadow:0 0 0 3px var(--edge)}
.search .icon{flex:none}
.search input{flex:1;min-width:0;height:100%;border:0;outline:0;background:none;font-size:1.15rem;color-scheme:dark}
.finder .can{height:46px}
.finder .cans button{padding:5px 8px}
.message{padding:4rem var(--pad);background:var(--film);color:#fff;font-size:1.3rem;text-align:center;overflow-wrap:anywhere}
.message .primary{margin-top:1.4rem}

#manageBody{transition:opacity .15s}
#manageBody[aria-busy]{opacity:.5}
.roll{padding:clamp(1.2rem,2.4vw,2.2rem) 0 clamp(1.8rem,3.4vw,3rem)}
.roll+.roll{border-top:26px solid transparent;background:${HOLE_ROW} 0 4px/22px 18px repeat-x border-box,linear-gradient(var(--film) 0 0) 0 0/100% 26px no-repeat border-box,var(--paper)}
.roll-head{display:flex;align-items:center;gap:clamp(.7rem,1.4vw,1.2rem);padding:0 var(--pad) clamp(.9rem,1.6vw,1.4rem)}
.roll-head .can{height:clamp(56px,6vw,88px);width:auto;flex:none;filter:drop-shadow(0 4px 6px #0006)}
.roll-head h2{min-width:0;font-size:clamp(1.8rem,4.4vw,4rem);overflow-wrap:anywhere}
.wall{--row:clamp(96px,12vw,176px);display:flex;flex-wrap:wrap;gap:12px 6px;padding:0 var(--pad)}
.wall::after{content:'';flex:100000 0 0}
.manage-frame{--w:calc(var(--ar)*var(--row));flex:calc(var(--ar)*100) 1 min(100%,var(--w));min-width:0;max-width:calc(var(--w)*1.7);text-align:left}
.manage-thumb{display:block;aspect-ratio:var(--ar);overflow:clip;background:var(--ph,#222)}
.manage-thumb img{width:100%;height:100%;object-fit:cover}
.manage-title{display:block;min-height:1.6em;padding-top:.3rem;font-size:.92rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

.foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.4rem 1.5rem;padding:40px var(--pad) calc(1.4rem + env(safe-area-inset-bottom));background:${HOLE_ROW} 0 4px/22px 18px repeat-x,var(--film)}
.foot .quiet{margin-right:-.9rem}
.pager{flex-basis:100%;display:flex;align-items:center;justify-content:center;gap:1rem;margin-bottom:1rem}
.pager button{display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:#fff;color:#000}
.pager button:disabled{opacity:.3}
.pager button:focus-visible{outline-color:#fff}
.notice{position:fixed;z-index:5;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));translate:-50% 0;width:max-content;max-width:calc(100vw - 28px);padding:32px 1.4rem;border-radius:5px;background:${PERFORATED};box-shadow:0 8px 30px #0007}
.notice:empty{display:none}

.editor{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;border:0;overflow:auto;overscroll-behavior:contain}
.editor[open]{display:grid;grid-template-columns:minmax(0,1fr) minmax(400px,38vw);align-items:center}
.editor:focus{outline:0}
.editor::backdrop{background:#000}
.editor-photo{display:grid;place-items:center;height:100%;padding:var(--pad)}
.editor-photo img{width:min(100%,calc((100svh - 2*var(--pad))*var(--ar)));aspect-ratio:var(--ar);object-fit:cover;background:var(--ph) center/cover}
.editor-side{padding:76px var(--pad) var(--pad) clamp(0px,1vw,1rem)}
.editor-side .details{grid-template-columns:minmax(0,1fr)}
.editor-side .field.filmStock{display:block}
.editor-side .cans{margin-bottom:1rem}
.editor-side .cans .can{height:72px}
.editor-file{margin-bottom:1.2rem;overflow-wrap:anywhere}
.editor .error-text{margin-top:1.2rem}
.confirm{margin-top:1.6rem}
.confirm .actions{margin-top:1rem}
.editor-close{position:absolute;top:calc(14px + env(safe-area-inset-top));right:var(--pad);display:grid;place-items:center;width:52px;height:52px;border-radius:50%;background:var(--ink);color:var(--paper)}

@media(max-width:900px){
  .editor[open]{display:block}
  .editor-photo{height:auto;padding:0}
  .editor-photo img{width:min(100%,calc(52svh*var(--ar)))}
  .editor-side{padding:1.2rem var(--pad) calc(1.6rem + env(safe-area-inset-bottom))}
  .editor-side .details{grid-template-columns:minmax(0,1fr) minmax(0,.6fr)}
  .editor-side .cameraBody{grid-column:1/-1}
  .editor-close{position:fixed;box-shadow:0 0 0 3px var(--paper)}
}
@media(max-width:640px){
  .bench{padding-bottom:1.6rem}
  /* One strip that scrolls sideways keeps the details in reach. */
  .film-frames{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}
  .queue-item{flex:none;width:calc(var(--ar)*var(--fh) + 8px)}
  .film,.film.loaded{--fh:112px}
  .cartridge{height:calc((var(--fh) + 52px)*1.04);margin:calc((var(--fh) + 52px)*-.02) -10px 0 -22px}
  .details{grid-template-columns:minmax(0,1fr) minmax(0,.6fr)}
  .field.cameraBody{grid-column:1/-1}
  .foot .quiet{margin:0 0 0 -.9rem}
  .field.filmStock{display:block}
  .cans{justify-content:space-between}
  .field .cans{margin-bottom:.9rem}
  .actions .primary{flex:1}
  .finder{display:block}
  .finder .cans{margin-top:12px}
}
@media(max-width:640px){.cans{gap:4px}}
@media(max-width:360px){.cans button{padding:6px}}
@media(hover:hover){
  .tools>*:hover{background:color-mix(in srgb,var(--ink) 14%,transparent)}
  .add:hover::before{background:#5a3818}
  .square:hover:not(:disabled){background:var(--ink);color:var(--paper)}
}
@media(prefers-reduced-motion:no-preference){
  .editor{transition:background-color .35s,color .35s}
  .pick img{transition:opacity .2s}
  .progress-fill{transition:transform .2s}
  .queue-item{animation:advance .5s var(--out) backwards}
  @keyframes advance{from{transform:translateX(-60px);opacity:0}}
  .notice{animation:rise .35s var(--out)}
  @keyframes rise{from{transform:translateY(30px);opacity:0}}
  @media(hover:hover){
    .manage-thumb{transition:scale .35s var(--out),rotate .35s var(--out)}
    .manage-frame:hover .manage-thumb{scale:.97;rotate:-.6deg}
  }
}
</style>`;
}
