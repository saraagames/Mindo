(() => {
    'use strict';

    const endpoint = 'https://abhinavmshukla.github.io/mindo/arena-updates.json';
    const message = document.getElementById('arena-message');
    const viewport = message?.closest('.arena-viewport');
    const greeting = document.getElementById('home-greeting');
    const displayedName = document.getElementById('playerName');
    if (!message || !viewport) return;

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const getLanguage = () => window.MindoLanguage?.get() || 'en';
    const holdMs = 4200, transitionMs = 470;
    const totalMs = holdMs + 2 * transitionMs;
    let updates = [], entries = [], index = 0;
    let hovering = false, touchUntil = 0, timer, animation;

    function next() {
        index = (index + 1) % entries.length;
        show();
    }

    function show() {
        clearTimeout(timer);
        animation?.cancel();

        const current = entries[index];
        const lang = getLanguage();
        if (greeting) {
            const hello = lang === 'hi' ? 'नमस्कार' : 'Hi';
            greeting.textContent = displayedName?.textContent.trim() ? hello + ', ' : hello;
        }
        const profileName = window.GOTIXProfile?.get()?.name?.trim();
        const playerName = profileName || (lang === 'hi' ? 'खिलाड़ी' : 'Player');

        message.textContent = current.replaceAll('{name}', () => playerName);
        viewport.setAttribute('aria-label', lang === 'hi' ? 'अखाड़ा अपडेट' : 'Arena Updates');
        if (entries.length < 2) return;
        const remaining = touchUntil - performance.now();
        if (remaining > 0) {
            timer = setTimeout(next, remaining);
            return;
        }
        if (hovering) return;

        if (!motion.matches && typeof message.animate === 'function') {
            animation = message.animate([
                { transform: 'translateX(105%)', opacity: 0, offset: 0 },
                { transform: 'translateX(0)', opacity: 1, offset: transitionMs / totalMs },
                { transform: 'translateX(0)', opacity: 1, offset: (holdMs + transitionMs) / totalMs },
                { transform: 'translateX(-105%)', opacity: 0, offset: 1 }
            ], { duration: totalMs });
        }
        timer = setTimeout(next, motion.matches ? holdMs : totalMs);
    }

    function refresh() {
        const lang = getLanguage();
        entries = updates.map(entry => typeof entry === 'string' ? entry : entry?.[lang] || entry?.en)
            .filter(entry => typeof entry === 'string' && entry.trim())
            .slice(0, 6).map(entry => entry.trim().slice(0, 180));
        if (!entries.length) entries = [lang === 'hi'
            ? 'लूडो, शतरंज, 18 गोटी और साँप-सीढ़ी ऑफ़लाइन खेलें।'
            : 'Play Ludo, Chess, 18 Goti and Saanp Seedhi offline.'];
        index = 0;
        show();
    }

    viewport.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        hovering = true;
        show();
    });
    viewport.addEventListener('pointerleave', event => {
        if (event.pointerType !== 'mouse') return;
        hovering = false;
        show();
    });
    viewport.addEventListener('pointerdown', event => {
        if (!['touch', 'pen'].includes(event.pointerType) || entries.length < 2) return;
        touchUntil = performance.now() + 3000;
        show();
    });
    document.getElementById('mindo-language')?.addEventListener('change', () => queueMicrotask(refresh));
    motion.addEventListener('change', show);
    refresh();

    fetch(endpoint, { cache: 'no-cache', credentials: 'omit', signal: AbortSignal.timeout?.(4500) })
        .then(response => {
            if (!response.ok) throw new Error('Arena feed unavailable');
            return response.json();
        })
        .then(data => {
            const incoming = Array.isArray(data) ? data : data?.messages;
            if (Array.isArray(incoming)) {
                updates = incoming;
                refresh();
            }
        })
        .catch(() => { /* Keep the bundled message when the feed is unavailable. */ });
})();
