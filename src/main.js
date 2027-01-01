import './style.css';

// ?uji=1 opens the unlabelled comparison page, everything else is the configurator.
if (new URLSearchParams(location.search).get('uji') === '1') import('./uji.js');
else import('./app.js');
