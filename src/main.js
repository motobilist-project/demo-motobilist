import './style.css';

const canDraw = () => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext(); // phones allow only a few
    return Boolean(gl);
  } catch { return false; }
};
function explain() {
  const p = document.createElement('p');
  p.id = 'no3d';
  p.setAttribute('role', 'alert');
  p.textContent = 'Perangkat atau browser ini tidak bisa menampilkan 3D. Coba buka di Chrome atau Safari terbaru.';
  document.getElementById('app').replaceChildren(document.querySelector('header'), p);
}

// ?uji=1 opens the unlabelled comparison page, everything else is the configurator.
if (!canDraw()) explain();
else if (new URLSearchParams(location.search).get('uji') === '1') import('./uji.js');
else import('./app.js');
