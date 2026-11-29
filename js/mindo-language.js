(() => {
    'use strict';
    const key = 'mindo.language';
    const labels = new Map(Object.entries({
        'Home':'होम','Rewards':'पुरस्कार','Games':'गेम','Profile':'प्रोफ़ाइल','Settings':'सेटिंग्स',
        'App language':'ऐप की भाषा','Language':'भाषा','Game Library':'गेम लाइब्रेरी',
        'Welcome Back':'फिर से स्वागत है','Coins':'सिक्के','Featured':'चुनिंदा गेम',
        'Play Now':'अभी खेलें','Play':'खेलें','Jump Back In':'फिर से खेलें','View All →':'सभी देखें →',
        'Coming Soon':'जल्द आ रहा है','My Profile':'मेरी प्रोफ़ाइल','Edit Name':'नाम बदलें','Game statistics':'गेम के आँकड़े',
        'Appearance':'दिखावट','Sound & feedback':'आवाज़ और प्रतिक्रिया','Dashboard music':'डैशबोर्ड संगीत',
        'Sound effects':'ध्वनि प्रभाव','Vibration':'कंपन','Help Center':'सहायता केंद्र',
        'How to Use Mindo':'Mindo का इस्तेमाल कैसे करें','How to Play':'कैसे खेलें','📖 How to Play':'📖 कैसे खेलें',
        'About Mindo':'Mindo के बारे में','About Developer':'डेवलपर के बारे में','Credits':'श्रेय',
        'Privacy Policy':'गोपनीयता नीति','Terms & Conditions':'नियम और शर्तें','Contact Support':'सहायता से संपर्क करें',
        'Welcome to Mindo':'Mindo में आपका स्वागत है','Choose Your Game':'अपना गेम चुनें',
        'Track Your Progress':'अपनी प्रगति देखें','Return to Your Games':'अपने गेम पर लौटें',
        'Explore classic Indian board games in one arena.':'\u090f\u0915 \u0939\u0940 \u091c\u0917\u0939 \u092d\u093e\u0930\u0924 \u0915\u0947 \u092a\u093e\u0930\u0902\u092a\u0930\u093f\u0915 \u092c\u094b\u0930\u094d\u0921 \u0917\u0947\u092e \u0916\u0947\u0932\u0947\u0902\u0964',
        'Tap Games in the bottom navigation to browse the game library.':'\u0938\u092d\u0940 \u0917\u0947\u092e \u0926\u0947\u0916\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0928\u0940\u091a\u0947 \u0917\u0947\u092e\u094d\u0938 \u092a\u0930 \u091f\u0948\u092a \u0915\u0930\u0947\u0902\u0964',
        'Your profile and rewards track your offline progress.':'\u0911\u092b\u093c\u0932\u093e\u0907\u0928 \u0916\u0947\u0932 \u0915\u0940 \u092a\u094d\u0930\u0917\u0924\u093f \u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932 \u0914\u0930 \u092a\u0941\u0930\u0938\u094d\u0915\u093e\u0930 \u092e\u0947\u0902 \u0926\u0947\u0916\u0947\u0902\u0964',
        'Jump Back In shows recently opened games. True match resume is available only when supported by the game.':'\u0939\u093e\u0932 \u092e\u0947\u0902 \u0916\u094b\u0932\u0947 \u0917\u090f \u0917\u0947\u092e \u092b\u093f\u0930 \u0938\u0947 \u0916\u094b\u0932\u0947\u0902\u0964 \u092a\u093f\u091b\u0932\u0940 \u092c\u093e\u091c\u093c\u0940 \u0935\u0939\u0940\u0902 \u0938\u0947 \u091c\u093e\u0930\u0940 \u0915\u0930\u0928\u0947 \u0915\u0940 \u0938\u0941\u0935\u093f\u0927\u093e \u091a\u0941\u0928\u093f\u0902\u0926\u093e \u0917\u0947\u092e\u094b\u0902 \u092e\u0947\u0902 \u0939\u0948\u0964',
        'Skip':'छोड़ें','Next →':'आगे →','Start Playing':'खेलना शुरू करें',
        'Game Already in Progress':'एक मैच पहले से चल रहा है','Resume Game':'मैच जारी रखें',
        'End & Play':'मैच खत्म करके खेलें','Mindo Home':'Mindo होम','← Mindo Home':'← Mindo होम',
        'Choose Your Mode':'मोड चुनें','Pass & Play':'साथ खेलें','Vs Computer':'कंप्यूटर के विरुद्ध',
        '2–4 players • One device':'2–4 खिलाड़ी • एक डिवाइस','Play against the computer • Offline':'कंप्यूटर के विरुद्ध • ऑफ़लाइन',
        'Choose Your Pawns':'अपनी गोटियाँ चुनें','Choose Difficulty':'कठिनाई चुनें',
        'Difficulty':'कठिनाई','Easy':'आसान','Medium':'मध्यम','Hard':'कठिन',
        'Start Game':'मैच शुरू करें','Start Battle ⚔️':'मैच शुरू करें ⚔️','Game Settings':'गेम सेटिंग्स',
        '⚙ Settings':'⚙ सेटिंग्स','← Modes':'← मोड','Exit':'बाहर निकलें',
        'Red':'लाल','Blue':'नीला','Yellow':'पीला','Green':'हरा','Goal':'लक्ष्य',
        'Got It ✓':'समझ गए ✓','Match Results':'मैच का नतीजा','Back to Modes':'मोड पर लौटें',
        'Music':'संगीत','Text to speech':'बोलकर बताना','Spoken step counting':'हर कदम की आवाज़',
        'Number Trail':'चाल की संख्या','Practice':'अभ्यास','Start Practice':'अभ्यास शुरू करें',
        'Side':'पक्ष','White':'सफ़ेद','Black':'काला','Random':'कोई भी','Clock':'घड़ी',
        'Next':'आगे','Promote Pawn':'प्यादे का प्रमोशन','Cancel':'रद्द करें','Board':'बोर्ड',
        'Pieces':'गोटियाँ','Metal':'धातु','Sound Pack':'साउंड पैक','King':'राजा','Queen':'वज़ीर',
        'Rook':'हाथी','Bishop':'ऊँट','Knight':'घोड़ा','Pawn':'प्यादा',
        'Resume':'जारी रखें','Play Again':'फिर खेलें','View Board':'बोर्ड देखें','Players':'खिलाड़ी',
        'Back':'वापस','Close':'बंद करें','Roll':'पासा फेंकें','Your Turn':'आपकी बारी','Computer':'कंप्यूटर',
        'Roll the dice on your turn and move that many spaces.':'अपनी बारी पर पासा फेंकें और उतने खाने आगे बढ़ें।',
        'Reach exactly 100 to win. If you roll too high, stay in place.':'जीतने के लिए ठीक 100 पर पहुँचें। ज़्यादा अंक आएँ तो वहीं रहें।'
    }).map(([english, hindi]) => [english.toLowerCase(), hindi]));
    const originals = new WeakMap();
    function get() {
        try { return localStorage.getItem(key) === 'hi' ? 'hi' : 'en'; }
        catch { return 'en'; }
    }

    function translate(node, language) {
        if (node.parentElement?.closest('script, style, textarea, [contenteditable], #playerName, #profileName')) return;
        const previous = originals.get(node);
        const original = previous && node.data === previous.rendered ? previous.original : node.data;
        const label = original.trim();
        const translated = language === 'hi' ? labels.get(label.toLowerCase()) : undefined;
        const rendered = translated ? original.replace(label, translated) : original;
        originals.set(node, { original, rendered });
        if (node.data !== rendered) node.data = rendered;
    }

    function translateTree(root, language) {
        if (root.nodeType === Node.TEXT_NODE) {
            translate(root, language);
            return;
        }
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) translate(walker.currentNode, language);
    }

    window.MindoLanguage = { get };
    document.documentElement.lang = get();
    document.addEventListener('DOMContentLoaded', () => {
        const select = document.getElementById('mindo-language');
        if (select) {
            select.value = get();
            select.addEventListener('change', () => {
                try { localStorage.setItem(key, select.value); }
                catch { select.value = get(); }
                document.documentElement.lang = get();
                translateTree(document.body, get());
            });
        }
        translateTree(document.body, get());
        new MutationObserver(records => {
            const language = get();
            if (language !== 'hi') return;
            for (const record of records) {
                if (record.type === 'characterData') translate(record.target, language);
                else for (const child of record.addedNodes) translateTree(child, language);
            }
        }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
})();
