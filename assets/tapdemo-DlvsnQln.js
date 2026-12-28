import{f as e}from"./letter-BdNqSW76.js";var t={name:`Seal & Tell`,email:`email-goes-here@example.com`,instagramHandle:`instagram-handle-here`,showLookSwitcher:!1},n=[{id:`ink`,label:`Ink`,blurb:`Pen lines and paper. Everything looks drawn by hand.`},{id:`desk`,label:`Desk`,blurb:`A candlelit writing desk, warm and dark.`},{id:`house`,label:`House`,blurb:`Bright, calm and typographic, with plenty of space.`},{id:`hybrid`,label:`Hybrid`,blurb:`A drawn world with one real wax seal in it.`}];function r(){return`/wax-seal-letters/`}function i(e,t=r()){return e===`home`?t:`${t}looks/${e}/`}var a=`
:host { all: initial; }
nav {
  position: fixed; left: 50%; bottom: 12px; transform: translateX(-50%);
  z-index: 2147483000; box-sizing: border-box; max-width: calc(100vw - 16px);
  display: flex; flex-wrap: nowrap; justify-content: center; gap: 2px; padding: 4px;
  background: #1c1b19; border-radius: 10px; font: 14px/1.2 system-ui, sans-serif;
}
a {
  box-sizing: border-box; min-height: 44px; min-width: 44px; padding: 0 14px;
  display: inline-flex; align-items: center; justify-content: center;
  color: #f2efe8; text-decoration: none; border-radius: 7px;
}
@media (max-width: 480px) { a { padding: 0 9px; font-size: 13px; } }
a:hover { background: #3a3835; }
a:focus-visible { outline: 2px solid #f2efe8; outline-offset: 1px; }
a[aria-current="page"] { background: #f2efe8; color: #1c1b19; font-weight: 700; }
`;function o(e){if(!t.showLookSwitcher)return null;let r=document.createElement(`div`);r.id=`look-switcher`;let o=r.attachShadow({mode:`open`}),s=document.createElement(`style`);s.textContent=a;let c=document.createElement(`nav`);c.setAttribute(`aria-label`,`Compare looks`);for(let t of n){let n=document.createElement(`a`);n.textContent=t.label,n.href=i(t.id),t.id===e.current&&n.setAttribute(`aria-current`,`page`),c.appendChild(n)}return o.append(s,c),(e.host??document.body).appendChild(r),{element:r,destroy(){r.remove()}}}function s(t={}){let n=t.durationMs??1400,r=`idle`,i=null,a=new Set,o=e=>{r=e;for(let t of[...a])t(e)},s=()=>{i!==null&&(clearTimeout(i),i=null)};return{get state(){return r},start(){r===`idle`&&(t.reducedMotion??e()?o(`opened`):(o(`tapping`),i=setTimeout(()=>{i=null,o(`opened`)},n)))},reset(){s(),o(`idle`)},subscribe(e){return a.add(e),()=>{a.delete(e)}}}}export{o as n,s as t};