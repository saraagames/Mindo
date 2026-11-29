(() => {
    'use strict';
    const games = {
        ludo: { title: 'Mindo Ludo', art: 'ludo', color: '#405497' },
        chess: { title: 'Mindo Chess', art: 'chess', color: '#51417b' },
        gotix18: { title: 'Mindo: 18 Goti', art: '18-goti-welcome.png', color: '#14294b' },
        'snakes-ladders': { title: 'Mindo Saanp Seedhi', art: 'snake', color: '#235c4a' }
    };
    const game = games[document.currentScript.dataset.game];
    if (!game) return;

    const overlay = document.createElement('div');
    overlay.className = 'mindo-match-welcome';
    overlay.hidden = true;
    overlay.dataset.game = document.currentScript.dataset.game;
    overlay.style.setProperty('--mindo-welcome-accent', game.color);

    const art = document.createElement('img');
    art.src = '../../assets/game-art/' + (game.art.endsWith('.png') ? game.art : game.art + '.webp');
    art.className = 'mindo-welcome-art';
    art.alt = '';
    art.width = 480;
    art.height = 270;

    const title = document.createElement('p');
    title.className = 'mindo-welcome-title';
    title.textContent = game.title.replace(/^Mindo:? /, '');
    const brand = document.createElement('img');
    brand.className = 'mindo-welcome-brand';
    brand.src = '../../icons/mindo-wordmark-compact.png';
    brand.alt = 'Mindo';
    overlay.setAttribute('role', 'img');
    overlay.setAttribute('aria-label', game.title);
    overlay.append(brand, title, art);
    document.body.append(overlay);

    let dismissTimer;
    window.MindoMatchWelcome = {
        show(onComplete) {
            clearTimeout(dismissTimer);
            overlay.hidden = false;
            const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            const duration = reducedMotion ? 500 : 2200;
            dismissTimer = setTimeout(() => {
                overlay.hidden = true;
                onComplete?.();
            }, duration);
        }
    };
})();
