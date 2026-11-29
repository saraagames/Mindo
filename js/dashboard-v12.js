/* GOTIX Dashboard v1.2: onboarding, help and safe launch coordination. */
(()=>{'use strict';
const $=id=>document.getElementById(id);
const tour=[['🎮','Welcome to Mindo','Explore classic Indian board games in one arena.'],['🕹️','Choose Your Game','Tap Games in the bottom navigation to browse the game library.'],['🏆','Track Your Progress','Your profile and rewards track your offline progress.'],['↩️','Return to Your Games','Jump Back In shows recently opened games. True match resume is available only when supported by the game.']];
let step=0;const tourKey='gotix-welcome-v12',recentKey='gotix-recent-v12',sessionKey='gotix-session-v12';
function showLanguagePicker() {
    const select = $('mindo-language');
    const dialog = document.createElement('dialog');
    dialog.className = 'tour-card';
    dialog.setAttribute('aria-labelledby', 'first-language-title');
    dialog.innerHTML = `<h2 id="first-language-title">Choose your language</h2>
        <p lang="hi">\u0905\u092a\u0928\u0940 \u092d\u093e\u0937\u093e \u091a\u0941\u0928\u0947\u0902</p>
        <div class="tour-actions">
            <button type="button" class="gold-btn" lang="en" value="en">English</button>
            <button type="button" class="outline-btn" lang="hi" value="hi">\u0939\u093f\u0928\u094d\u0926\u0940</button>
        </div>`;
    dialog.addEventListener('cancel', event => event.preventDefault());
    dialog.querySelectorAll('button').forEach(button => {
        button.addEventListener('click', () => {
            select.value = button.value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            dialog.close();
            dialog.remove();
            showPlayerNamePicker();
        });
    });
    document.body.append(dialog);
    dialog.showModal();
}
function showPlayerNamePicker() {
    const hindi = window.MindoLanguage?.get() === 'hi';
    const dialog = document.createElement('dialog');
    dialog.className = 'tour-card';
    dialog.setAttribute('aria-labelledby', 'first-name-title');
    dialog.innerHTML = `<form>
        <h2 id="first-name-title"><label for="first-player-name">${hindi ? '\u0906\u092a\u0915\u093e \u0916\u093f\u0932\u093e\u0921\u093c\u0940 \u0928\u093e\u092e' : 'Your player name'}</label></h2>
        <p id="first-name-hint">${hindi ? '\u0935\u0948\u0915\u0932\u094d\u092a\u093f\u0915\u0964 \u0907\u0938\u0947 \u092c\u093e\u0926 \u092e\u0947\u0902 \u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932 \u092e\u0947\u0902 \u092c\u0926\u0932 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964' : 'Optional. You can change it later in Profile.'}</p>
        <input id="first-player-name" type="text" maxlength="24" autocomplete="nickname" aria-describedby="first-name-hint">
        <div class="tour-actions">
            <button type="button" class="outline-btn">${hindi ? '\u091b\u094b\u0921\u093c\u0947\u0902' : 'Skip'}</button>
            <button type="submit" class="gold-btn">${hindi ? '\u0906\u0917\u0947 \u092c\u0922\u093c\u0947\u0902' : 'Continue'}</button>
        </div>
    </form>`;
    const input = dialog.querySelector('input');
    input.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin:12px 0;padding:10px 12px;border:1px solid #a98649;border-radius:9px;background:#101a2e;color:#fff2da;font:inherit;font-size:16px';
    const finish = () => {
        dialog.close();
        dialog.remove();
        showTour();
        $('tourNext').focus();
    };
    dialog.querySelector('form').addEventListener('submit', event => {
        event.preventDefault();
        if (input.value.trim()) window.GOTIXProfile.rename(input.value);
        finish();
    });
    const skipButton = dialog.querySelector('button[type=button]');
    skipButton.addEventListener('click', finish);
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        finish();
    });
    document.body.append(dialog);
    dialog.showModal();
    skipButton.focus();
}
function showTour(){step=0;drawTour();$('tourOverlay').hidden=false}function drawTour(){let [icon,title,desc]=tour[step];$('tourVisual').textContent=icon;$('tourStep').textContent=`${window.MindoLanguage?.get() === 'hi' ? `${tour.length} \u092e\u0947\u0902 \u0938\u0947 ${step+1}` : `${step+1} OF ${tour.length}`}`;$('tourTitle').textContent=title;$('tourText').textContent=desc;$('tourNext').textContent=step===tour.length-1?'START PLAYING':'NEXT →'}function closeTour(){const firstVisit=!localStorage.getItem(tourKey);localStorage.setItem(tourKey,'done');$('tourOverlay').hidden=true;if(firstVisit)document.querySelector('.nav [data-go=play]').click()}$('tourSkip').onclick=closeTour;$('tourNext').onclick=()=>{if(step<tour.length-1){step++;drawTour()}else closeTour()};$('replayTour').onclick=showTour;
const games=[{"id":"chausar","name":"Mindo Chausar","path":"games/chausar/index.html","art":"assets/game-art/chausar.png"},{"id":"chauka-bara","name":"Mindo Chauka Barah","path":"games/chauka-bara/index.html","art":"assets/game-art/chauka-barah.webp"},{"id":"bagh-bakri","name":"Mindo: Tiger & Sheep","path":"games/bagh-bakri/index.html","art":"assets/game-art/bagh-bakri.webp"},{"id":"mens-morris","name":"Mindo Men’s Morris","path":"games/mens-morris/index.html","art":"assets/game-art/mens-morris.webp"},{"id":"gotix18","name":"Mindo: 18 Goti","path":"games/gotix18/index.html","art":"assets/game-art/18.webp"},{"id":"ludo","name":"Mindo Ludo","path":"games/ludo/index.html","art":"assets/game-art/ludo.webp"},{"id":"snakes-ladders","name":"Mindo Saanp Seedhi","path":"games/snakes-ladders/index.html","art":"assets/game-art/snake.webp"},{"id":"chess","name":"Mindo Chess","path":"games/chess/index.html","art":"assets/game-art/chess.webp"}];
function getRecent(){try{return JSON.parse(localStorage.getItem(recentKey)||'[]')}catch{return []}}function activeSession(){
    try {
        const session=JSON.parse(localStorage.getItem(sessionKey)||'null');
        if(!session||session.mode==='online')return session;
        const keys={'chausar':'mindo-chausar-match-v1','chauka-bara':'mindo-chauka-barah-v1','bagh-bakri':'mindo-tiger-sheep-v1','mens-morris':'mindo-morris-match-v1',ludo:'gotix-offline-ludo-v2',gotix18:'gotix18-offline-match-v1',chess:'gotix-chess-match-v1','snakes-ladders':'gotix-snakes-ladders-match-v1'};
        const key=keys[session.id];
        if(!key)return session;
        const saved=JSON.parse(localStorage.getItem(key)||'null');
        const finished=saved&&(saved.gameOver===true||saved.matchFinished===true||
            (['chausar','chauka-bara','bagh-bakri','mens-morris'].includes(session.id)&&saved.result!==null)||(session.id==='chess'&&!!saved.result)||(session.id==='snakes-ladders'&&saved.winner!=null));
        if(saved&&!finished)return session;
        localStorage.removeItem(sessionKey);
        return null;
    } catch { return null; }
}
function recentCards() {
    const session = activeSession();
    const storedRecent = getRecent();
    const recent = Array.isArray(storedRecent) ? storedRecent : [];
    const saved = session?.resumable && games.some(game => game.id === session.id) ? session.id : null;
    const choices = games.filter(game => game.id !== saved);
    const featuredPool = choices.length ? choices : games;
    const day = Math.floor(Date.now() / 86400000);
    const featured = featuredPool[day % featuredPool.length];
    $('featuredArt').src = featured.art;
    $('featuredArt').alt = featured.name + ' game artwork';
    $('featuredTitle').textContent = featured.name;
    const subtitles = {'chausar':'Team Race','chauka-bara':'3 & 9 Goti','bagh-bakri':'Hunt & Trap','mens-morris':'3 & 9 pieces',gotix18:'Traditional Strategy',ludo:'Dice & Race',chess:'Royal Strategy','snakes-ladders':'Luck & Adventure'};
    $('featuredSubtitle').textContent = subtitles[featured.id];
    $('featuredLink').href = featured.path;

    const ids = [...new Set([saved, ...recent, ...games.map(game => game.id)])];
    const cards = ids.map(id => games.find(game => game.id === id))
        .filter(game => game && game.id !== featured.id).slice(0, 2);
    const fragment = document.createDocumentFragment();
    for (const game of cards) {
        const resume = game.id === saved;
        const card = document.createElement('a');
        card.className = 'quick-card';
        card.href = resume ? session.resumePath : game.path;
        const image = document.createElement('img');
        image.src = game.art;
        image.alt = '';
        const title = document.createElement('strong');
        title.textContent = game.name;
        const badge = document.createElement('span');
        badge.className = 'quick-badge';
        badge.textContent = resume ? 'RESUME' : recent.includes(game.id) ? 'PLAY AGAIN' : 'PLAY';
        card.append(image, title, badge);
        fragment.append(card);
    }
    $('quickGames').replaceChildren(fragment);
}
// Games must explicitly register a restorable snapshot before a RESUME badge is shown.
window.GOTIXSession={get:activeSession,register(snapshot){if(!snapshot||!games.some(g=>g.id===snapshot.id)||!snapshot.resumable||!snapshot.resumePath)throw Error('A valid restorable game snapshot is required');localStorage.setItem(sessionKey,JSON.stringify(snapshot));recentCards()},clear(){localStorage.removeItem(sessionKey);recentCards()}};
function launch(game){const list=[game.id,...getRecent().filter(x=>x!==game.id)].slice(0,5);localStorage.setItem(recentKey,JSON.stringify(list));window.location.href=game.path}
// Prevent switching away from a registered active game without explicit confirmation.
document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;const href=a.getAttribute('href')||'';const game=games.find(g=>href===g.path);if(!game)return;e.preventDefault();const session=activeSession();if(session&&session.id!==game.id){$('sessionMessage').textContent=`Your ${games.find(g=>g.id===session.id)?.name||'other'} match is still in progress. Starting ${game.name} will end it.`;$('sessionDialog').hidden=false;$('sessionResume').onclick=()=>{$('sessionDialog').hidden=true;if(session.resumable&&session.resumePath)window.location.href=session.resumePath};$('sessionEnd').onclick=()=>{if(session.mode==='online'){$('sessionMessage').textContent='Online forfeits must be confirmed by the game server. Return to your current game and use its Leave option.';return}if(session.id==='chausar')localStorage.removeItem('mindo-chausar-match-v1');if(session.id==='chauka-bara')localStorage.removeItem('mindo-chauka-barah-v1');if(session.id==='bagh-bakri')localStorage.removeItem('mindo-tiger-sheep-v1');if(session.id==='mens-morris')localStorage.removeItem('mindo-morris-match-v1');if(session.id==='chess')localStorage.removeItem('gotix-chess-match-v1');if(session.id==='snakes-ladders')localStorage.removeItem('gotix-snakes-ladders-match-v1');window.GOTIXSession.clear();$('sessionDialog').hidden=true;launch(game)};return}launch(game)},true);
const details={"rules":["How to Play","<p>Open a game and choose How to Play or its in-game rules. Mindo Chess also includes interactive lessons.</p>"],"faq":["Frequently Asked Questions","<p>Mindo\u2019s four available games can be played offline. Use Resume when a saved match is available. Android backup settings can affect whether local data is restored after reinstalling.</p>"],"about":["About Mindo","<p>Mindo brings traditional Indian board games and chess together in one offline app.</p><p>Version 1.0.0</p>"],"developer":["About Developer","<p>Developed by \u2014 <strong>Abhinav Shukla</strong></p><p>Contributors \u2014 Arush Shukla, Anuj Shukla</p>"],"privacy":["Privacy Policy","<p>Mindo is an offline board-game app developed by Abhinav Shukla. Mindo stores your display name, preferences, game progress and statistics on your device so you can resume games and see your results. Mindo does not require an account. This version does not send game data to a Mindo server or share it with advertising partners.</p><p>You can remove the app\u2019s local data using Android Settings \u2192 Apps \u2192 Mindo \u2192 Storage \u2192 Clear data. Android may back up or restore eligible app data according to your device and account settings. You can manage those backups in Android settings.</p><p>If you email support, we receive your email address and the information you choose to send. We use it to respond and troubleshoot, and retain it as needed to handle the request. Please avoid including passwords or sensitive information.</p><p>For privacy questions or deletion of a support email, contact <a href=\"mailto:contact.saraagames@gmail.com\">contact.saraagames@gmail.com</a>.</p><p>Support website: <a href=\"https://abhinavmshukla.github.io/mindo/\" target=\"_blank\" rel=\"noopener\">Mindo Support</a>.</p>"],"terms":["Terms & Conditions","<p>Mindo is provided for personal entertainment. Save data and rewards are stored locally. In-game coins and XP have no cash value. Clearing app data can remove saved matches and progress.</p><p>Game availability may change in future releases. Items marked Coming Soon are previews. For questions or to report a bug, use Contact Support.</p>"],"support":["Contact Support","<p>Email <a href=\"mailto:contact.saraagames@gmail.com?subject=Mindo%20support\">contact.saraagames@gmail.com</a>. Please include Mindo version 1.0.0, the game name, your Android version and the steps that caused the issue.</p><p>Support website: <a href=\"https://abhinavmshukla.github.io/mindo/\" target=\"_blank\" rel=\"noopener\">Mindo Support</a>.</p>"]};
document.querySelectorAll('[data-help]').forEach(b=>b.addEventListener('click',()=>{const [title,html]=details[b.dataset.help];$('helpDetail').hidden=false;$('helpDetail').innerHTML=`<h2>${title}</h2>${html}`;$('helpDetail').scrollIntoView({block:'nearest',behavior:'smooth'})}));
recentCards();if (!localStorage.getItem(tourKey)) showLanguagePicker();
})();
