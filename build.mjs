import fs from 'fs';
const dir = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const b64 = (p) => fs.readFileSync(dir + 'tex/' + p).toString('base64');
const png = (p) => 'data:image/png;base64,' + b64(p);

let h = fs.readFileSync(dir + 'index.html', 'utf8');
// drop texture-cropper scripts left by earlier runs so rebuilds are idempotent
h = h.replace(/<script>(?:(?!<\/script>)[\s\S])*?left\+\+; var im = new Image\(\)[\s\S]*?<\/script>\s*/g, '');

// keep the form's inner content
const bi = h.indexOf('<div class="wow-form-body">');
const bj = h.indexOf('</div>\n</form>', bi);
const inner = h.slice(bi + '<div class="wow-form-body">'.length, bj);

const css = `
@font-face { font-family: 'Friz Quadrata TT'; src: url(data:font/ttf;base64,${b64('fonts/frizqt__.ttf')}) format('truetype'); }
:root {
  --gold: #ffd100; --white: #fff; --grey: #9d9d9d; --green: #1eff00;
  --font: 'Friz Quadrata TT', 'Palatino Linotype', Georgia, serif;
  --marble: url(${png('framegeneral/ui-background-marble.png')});
  --brown: url(${png('framegeneral/uicommonbackgrounds.png')});
}
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
html, body { min-height: 100vh; }
body {
  display: flex; align-items: center; justify-content: center;
  font: 12px var(--font); color: var(--white);
  background: radial-gradient(ellipse at 50% 40%, #1d1a17 0%, #0a0908 75%, #000 100%);
}
main { width: 100%; max-width: 420px; padding: 16px; }

/* Frame built from uiframemetal atlas pieces */
.wowframe { position: relative; padding: 42px 14px 20px; background: var(--marble); box-shadow: 0 12px 40px rgba(0,0,0,.85); }
.wowframe .e { position: absolute; display: block; pointer-events: none; background-repeat: no-repeat; z-index: 2; }
.e.tl  { left: 0;  top: 0;    width: 30px; height: 20px; background-image: var(--p-tl); }
.e.tr  { right: 0; top: 0;    width: 30px; height: 20px; background-image: var(--p-tl); transform: scaleX(-1); }
.e.bl  { left: 0;  bottom: 0; width: 30px; height: 20px; background-image: var(--p-tl); transform: scaleY(-1); }
.e.br  { right: 0; bottom: 0; width: 30px; height: 20px; background-image: var(--p-tl); transform: scale(-1,-1); }
.e.top { left: 30px; right: 30px; top: 0;    height: 12px; background-image: var(--p-top); background-repeat: repeat-x; }
.e.bot { left: 30px; right: 30px; bottom: 0; height: 12px; background-image: var(--p-top); background-repeat: repeat-x; transform: scaleY(-1); }
.e.lft { left: 0;  top: 34px; bottom: 20px; width: 13px; background-image: var(--p-l); background-repeat: repeat-y; }
.e.rgt { right: 0; top: 34px; bottom: 20px; width: 13px; background-image: var(--p-l); background-repeat: repeat-y; transform: scaleX(-1); }
.e.jl  { left: 0;  top: 20px; width: 30px; height: 14px; background-image: var(--p-jl); }
.e.jr  { right: 0; top: 20px; width: 30px; height: 14px; background-image: var(--p-jl); transform: scaleX(-1); }
.e.rail{ left: 30px; right: 30px; top: 20px; height: 14px; background-image: var(--p-rail); background-repeat: repeat-x; }

.wow-frame-titlebar { position: absolute; left: 0; right: 0; top: 10px; height: 14px; text-align: center; z-index: 3; pointer-events: none; }
.wow-frame-titlebar-text { font: 13px/14px var(--font); color: var(--gold); text-shadow: 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, -1px -1px 0 #000; }


/* Inset panel */
.wow-form-body {
  position: relative; z-index: 1; padding: 10px 6px 4px;
  background: linear-gradient(rgba(0,0,0,.62), rgba(0,0,0,.62)), var(--brown);
  border: 14px solid transparent;
  border-image: var(--p-inset) 14 / 14px stretch;
  margin: 0 -4px;
}

label { display: block; margin: 0 0 3px 2px; font: 13px var(--font); color: var(--gold); text-shadow: 1px -1px 0 #000; }

/* Edit box (Common-Input-Border) */
input[type=text] {
  display: block; width: 100%; height: 22px; margin-bottom: 10px; padding: 0 9px;
  font: 12px var(--font); color: var(--white); background: rgba(0,0,0,.55); outline: none;
  border-style: solid; border-width: 0 8px; border-color: transparent;
  border-image: var(--p-inp) 0 8 fill / 0 8px stretch; padding: 0 2px;
}
input::placeholder { color: #6a6a6a; }

/* Dropdown (CommonDropdown bar) */
select {
  display: block; width: 100%; height: 25px; margin-bottom: 10px; padding: 0 2px;
  font: 12px var(--font); color: var(--white); outline: none; cursor: pointer;
  -webkit-appearance: none; appearance: none; background: transparent;
  border-style: solid; border-width: 0 24px 0 10px; border-color: transparent;
  border-image: var(--p-dd) 0 24 0 10 fill / 0 24px 0 10px stretch;
}
select:hover { border-image-source: var(--p-ddh); }
select option { background: #0b0b0b; color: #fff; }

.hint { margin: -6px 2px 10px; font-size: 11px; line-height: 1.3; color: var(--grey); }

/* Red panel buttons (UI-Panel-Button) */
#generate, #copy {
  position: relative; display: block; width: 100%; height: 22px; margin-bottom: 6px; padding: 0;
  font: 12px/22px var(--font); color: var(--gold); text-shadow: 1px -1px 0 #000, -1px 1px 0 #000;
  background: none; cursor: pointer; outline: none;
  border-style: solid; border-width: 0 12px; border-color: transparent;
  border-image: var(--p-btn) 0 12 fill / 0 12px stretch;
}
#generate:active, #copy:active { border-image-source: var(--p-btnd); padding-top: 1px; }
#generate::after, #copy::after {
  content: ''; position: absolute; inset: 0 -12px; pointer-events: none; opacity: 0;
  background: var(--p-btnh) 0 0 / 100% 100% no-repeat; mix-blend-mode: screen;
}
#generate:hover::after, #copy:hover::after { opacity: 1; }
#generate:hover, #copy:hover { color: #fff; }
#copy[hidden] { display: none; }

#status { min-height: 1.2em; text-align: center; font-size: 12px; color: var(--grey); text-shadow: 1px -1px 0 #000; }
#status:not(:empty) { color: var(--green); }

.where { margin-top: 8px; }
.where summary { cursor: pointer; list-style: none; font-size: 12px; color: var(--gold); text-shadow: 1px -1px 0 #000; }
.where summary::-webkit-details-marker { display: none; }
.where summary::before { content: ''; display: inline-block; margin-right: 6px; border-left: 5px solid var(--gold); border-top: 4px solid transparent; border-bottom: 4px solid transparent; }
.where[open] summary::before { transform: rotate(90deg); }
.where ol { margin: 8px 0 0 18px; color: var(--white); line-height: 1.5; }
.where li { margin-bottom: 8px; }
.where strong { color: var(--gold); font-weight: normal; }
.where img { display: block; max-width: 100%; height: auto; margin-top: 5px; border: 1px solid #000; }
kbd { color: var(--gold); }
`;

const body = `<main><form id="generate-form" class="wowframe">
<i class="e tl"></i><i class="e tr"></i><i class="e bl"></i><i class="e br"></i><i class="e top"></i><i class="e bot"></i><i class="e lft"></i><i class="e rgt"></i><i class="e rail"></i><i class="e jl"></i><i class="e jr"></i>
<div class="wow-frame-titlebar"><span class="wow-frame-titlebar-text">CrackedXP</span></div>
<div class="wow-form-body">${inner}</div>
</form><span id="built" hidden></span><span id="addon" hidden></span></main>
<script>
(function () {
  var A = {
    metal: '${png('framegeneral/uiframemetal.png')}',
    btn: '${png('buttons/ui-panel-button-up.png')}',
    btnd: '${png('buttons/ui-panel-button-down.png')}',
    btnh: '${png('buttons/ui-panel-button-highlight.png')}',
    inp: '${png('common/common-input-border.png')}',
    dd: '${png('common/commondropdown.png')}'
  };
  var root = document.documentElement.style, img = {}, left = 0;
  function crop(im, x, y, w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, x, y, w, h, 0, 0, w, h); return c.toDataURL(); }
  function set(n, d) { root.setProperty('--p-' + n, 'url(' + d + ')'); }
  function build() {
    set('tl', crop(img.metal, 277, 13, 30, 20));
    set('top', crop(img.metal, 380, 13, 20, 12));
    set('l', crop(img.metal, 277, 105, 13, 24));
    set('jl', crop(img.metal, 277, 33, 30, 14));
    set('rail', crop(img.metal, 380, 33, 20, 14));
    var c = document.createElement('canvas'); c.width = 256; c.height = 264; var x = c.getContext('2d');
    x.drawImage(img.metal, 10, 0, 256, 132, 0, 132, 256, 132);
    x.save(); x.translate(0, 132); x.scale(1, -1); x.drawImage(img.metal, 10, 0, 256, 132, 0, 0, 256, 132); x.restore();
    set('inset', c.toDataURL());
    set('btn', crop(img.btn, 1, 1, 78, 21));
    set('btnd', crop(img.btnd, 1, 1, 78, 21));
    set('btnh', crop(img.btnh, 0, 0, 80, 22));
    set('inp', crop(img.inp, 0, 0, 128, 20));
    set('dd', crop(img.dd, 94, 3, 95, 25));
    set('ddh', crop(img.dd, 292, 3, 95, 25));
  }
  Object.keys(A).forEach(function (k) { left++; var im = new Image(); im.onload = function () { img[k] = im; if (!--left) build(); }; im.src = A[k]; });
})();
</script>`;

// swap style, body markup, CSP
const si = h.indexOf('<style>'), se = h.indexOf('</style>') + 8;
h = h.slice(0, si) + '<style>' + css + '</style>' + h.slice(se);
const bs = h.indexOf('<body>') + 6;
const be = h.indexOf('<script', bs);
h = h.slice(0, bs) + '\n' + body.split('<script>')[0] + h.slice(be);
// my texture script goes just before </body>
h = h.replace('</body>', '<script>' + body.split('<script>')[1].replace('</script>', '') + '</script>\n</body>');
h = h.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*">/,
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; font-src data:; img-src data:; connect-src \'none\'; form-action \'none\'; base-uri \'none\'">');
fs.writeFileSync(dir + 'index.html', h);
console.log('ok', h.length);
