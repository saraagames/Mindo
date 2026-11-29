let CANVAS = null;
        let CTX = null;

        let config = {
            lang: window.MindoLanguage.get(),
            mode: 'pvp',
            aiDiff: 'medium',
            aiSpeed: [300, 700, 1200].includes(Number(localStorage.getItem('gotix_ai_speed'))) ? Number(localStorage.getItem('gotix_ai_speed')) : 700,
            boardTheme: 'royal',
            pieceTheme: 'red_black',
            pieceStyle: 'vertical',
            soundEnabled: (() => { try { const v=JSON.parse(localStorage.getItem('gotix-dashboard-v41')||'{}'); return typeof v.sfx==='boolean'?v.sfx:localStorage.getItem('gotix_sound_enabled') !== 'false'; } catch(_) {return true;} })(),
            bgmEnabled: (() => { try { const v=JSON.parse(localStorage.getItem('gotix-dashboard-v41')||'{}'); return typeof v.music==='boolean'?v.music:localStorage.getItem('gotix_bgm_enabled') !== 'false'; } catch(_) {return false;} })(),
            musicVolume: Number(localStorage.getItem('gotix_music_volume') ?? .25),
            sfxVolume: Number(localStorage.getItem('gotix_sfx_volume') ?? .6),
            username: localStorage.getItem('gutika_username') || 'Player_' + Math.floor(Math.random() * 9000 + 1000)
        };

        // User Stats & Reward Points State
        let userStats = JSON.parse(localStorage.getItem('gutika_stats')) || { 
            played: 0, 
            wins: 0, 
            losses: 0,
            coins: 100,
            xp: 10
        };

        let onlineState = { 
            roomCode: null, 
            role: null, 
            unsubscribe: null, 
            roomRef: null, 
            connected: false, 
            startedLocally: false,
            moveTimer: 120,
            turnDeadline: null,
            timeoutCounts: {P1: 0, P2: 0},
            resolvingTimeout: false,
            lastAlertTurnKey: null,
            lastTickSecond: null,
            turnInterval: null,
            syncInterval: null,
            resultReason: null
        };

        let gameState = {
            board: new Array(37).fill(null),
            turn: 'P1',
            selectedNode: null,
            legalMoves: [],
            multiCaptureActive: false,
            p1Count: 18,
            p2Count: 18,
            gameOver: false,
            history: [],
            moveLogs: [],
            elapsedSeconds: 0,
            timerInterval: null
        };

        // Offline snapshots are stored locally; online room state is never copied here.
        const GOTIX18_SAVE_KEY = 'gotix18-offline-match-v1';
        const GOTIX_GLOBAL_SESSION = 'gotix-session-v12';
        function readOfflineSave() {
            try {
                const v = JSON.parse(localStorage.getItem(GOTIX18_SAVE_KEY) || 'null');
                if (!v || v.version !== 1 || !['ai', 'pvp'].includes(v.mode) ||
                    !Array.isArray(v.board) || v.board.length !== 37 ||
                    !v.board.every(x => x === null || x === 'P1' || x === 'P2') ||
                    !['P1', 'P2'].includes(v.turn) || v.gameOver ||
                    v.p1Count !== v.board.filter(x => x === 'P1').length ||
                    v.p2Count !== v.board.filter(x => x === 'P2').length) return null;
                return v;
            } catch (_) { return null; }
        }
        function clearOfflineSave() {
            localStorage.removeItem(GOTIX18_SAVE_KEY);
            try {
                const active = JSON.parse(localStorage.getItem(GOTIX_GLOBAL_SESSION) || 'null');
                if (active?.id === 'gotix18') localStorage.removeItem(GOTIX_GLOBAL_SESSION);
            } catch (_) { /* Ignore invalid old metadata. */ }
        }
        const repetitionLimit = 5;
        let positionHistory = [];

        function positionKey(board, turn) {
            return turn + ':' + board.map(piece => piece === 'P1' ? '1' : piece === 'P2' ? '2' : '0').join('');
        }

        function repetitionWinner(board) {
            const difference = evaluateBoard(board);
            if (difference === 0) return null;
            return difference > 0 ? 'P2' : 'P1';
        }

        function recordTurnPosition() {
            const key = positionKey(gameState.board, gameState.turn);
            positionHistory.push(key);
            return positionHistory.filter(position => position === key).length;
        }

        let startingWithWelcome = false;
        let chainCaptures = 0;
        function saveOfflineMatch() {
            if (startingWithWelcome) return;
            if (config.mode === 'online' || gameState.gameOver || !gameState.board ||
                document.getElementById('modal-start-menu')?.classList.contains('hidden') === false) return;
            const snapshot = {
                version: 1, mode: config.mode, aiDiff: config.aiDiff, board: gameState.board.slice(),
                turn: gameState.turn, p1Count: gameState.p1Count, p2Count: gameState.p2Count,
                multiCaptureActive: gameState.multiCaptureActive, chainCaptures,
                selectedNode: gameState.multiCaptureActive ? gameState.selectedNode : null,
                positionHistory, history: gameState.history.slice(-50), moveLogs: gameState.moveLogs.slice(0, 100),
                elapsedSeconds: gameState.elapsedSeconds, gameOver: false, savedAt: Date.now()
            };
            try {
                localStorage.setItem(GOTIX18_SAVE_KEY, JSON.stringify(snapshot));
                localStorage.setItem(GOTIX_GLOBAL_SESSION, JSON.stringify({
                    id: 'gotix18', mode: config.mode, resumable: true,
                    resumePath: 'games/gotix18/index.html?resume=1', savedAt: snapshot.savedAt
                }));
            } catch (error) { console.warn('Mindo: 18 Goti offline save failed', error); }
        }
        function restoreOfflineMatch() {
            const saved = readOfflineSave();
            if (!saved) return false;
            if (aiActionTimer !== null) { clearTimeout(aiActionTimer); aiActionTimer = null; }
            activeAnimation = null;
            config.mode = saved.mode;
            config.aiDiff = saved.aiDiff || config.aiDiff;
            gameState.board = saved.board.slice();
            gameState.turn = saved.turn;
            gameState.p1Count = saved.p1Count;
            gameState.p2Count = saved.p2Count;
            gameState.gameOver = false;
            gameState.history = Array.isArray(saved.history) ? saved.history : [];
            gameState.moveLogs = Array.isArray(saved.moveLogs) ? saved.moveLogs : [];
            gameState.elapsedSeconds = Number(saved.elapsedSeconds) || 0;
            gameState.multiCaptureActive = !!saved.multiCaptureActive;
            chainCaptures = gameState.multiCaptureActive ? Math.max(1, Number(saved.chainCaptures) || 1) : 0;
            gameState.selectedNode = gameState.multiCaptureActive ? saved.selectedNode : null;
            positionHistory = Array.isArray(saved.positionHistory) && saved.positionHistory.every(key => /^P[12]:[012]{37}$/.test(key))
                ? saved.positionHistory : [];
            if (!positionHistory.length && !gameState.multiCaptureActive) recordTurnPosition();
            gameState.legalMoves = gameState.multiCaptureActive && Number.isInteger(saved.selectedNode)
                ? getLegalMovesForPiece(saved.selectedNode, gameState.board, gameState.turn, true) : [];
            document.getElementById('modal-start-menu').classList.add('hidden');
            updateMoveLogUI(); updateUI(); startTimer();
            gameState.elapsedSeconds = Number(saved.elapsedSeconds) || 0;
            resizeCanvas(); render();
            if (config.mode === 'ai' && gameState.turn === 'P2') {
                if (gameState.multiCaptureActive && gameState.legalMoves.length) {
                    scheduleAiAction(() => executeMove(gameState.selectedNode, gameState.legalMoves[0]));
                } else scheduleAiAction(makeAiMove);
            }
            return true;
        }
        function confirmReplaceOfflineMatch() {
            const existing = readOfflineSave();
            if (!existing) return true;
            return window.confirm(`An unfinished ${existing.mode === 'ai' ? 'Vs Computer' : 'Pass & Play'} match is saved. Starting a new match will replace it. Continue?`);
        }
        window.addEventListener('pagehide', saveOfflineMatch);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') saveOfflineMatch();
        });

        // Mindo: 18 Goti Royal Sound Pack: offline original audio, separate music/SFX volumes.
        class SoundFX {
            constructor() {
                this.ctx = null;
                this.music = new Audio('audio/royal-home.wav');
                this.music.loop = true;
                this.music.preload = 'auto';
                this.files = {};
                ['select','move','capture','capture-opponent','victory','loss','game-start','button-click','timer-warning','opponent-connected'].forEach(k => {
                    const a = new Audio(`audio/${k}.wav`);
                    a.preload = 'auto';
                    this.files[k] = a;
                });
                this.music.volume = 0;
                this.unlocked = false;
                this.winPlayed = false;
                this.fade = null;
            }
            init() {
                if (!this.ctx) {
                    const AC = window.AudioContext || window.webkitAudioContext;
                    if (AC) this.ctx = new AC();
                }
                if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
            }
            unlock() {
                this.unlocked = true;
                this.init();
                this.updateMusic();
            }
            sfx(key) {
                if (!config.soundEnabled) return;
                const a = this.files[key];
                if (!a) return;
                try {
                    const copy = a.cloneNode();
                    copy.volume = Math.max(0, Math.min(1, config.sfxVolume ?? .6));
                    copy.play().catch(() => {});
                } catch (e) { /* audio unavailable; gameplay unaffected */ }
            }
            playBeep(freq, type = 'sine', duration = .15, vol = .1) {
                if (!config.soundEnabled) return;
                this.init();
                if (!this.ctx) return;
                try {
                    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
                    osc.type = type;
                    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
                    gain.gain.setValueAtTime(vol * (config.sfxVolume ?? .6), this.ctx.currentTime);
                    gain.gain.exponentialRampToValueAtTime(.001, this.ctx.currentTime + duration);
                    osc.connect(gain); gain.connect(this.ctx.destination);
                    osc.start(); osc.stop(this.ctx.currentTime + duration);
                } catch(e) {}
            }
            playSelect() { this.sfx('select'); }
            playButtonClick() { this.sfx('button-click'); }
            playGameStart() { this.sfx('game-start'); }
            playTimerWarning() { this.sfx('timer-warning'); }
            playOpponentConnected() { this.sfx('opponent-connected'); }
            playMove() { this.sfx('move'); }
            playCapture(isMine = true, count = 1) {
                this.sfx(isMine ? 'capture' : 'capture-opponent');
                this.playBeep(440 * 2 ** (Math.min(count - 1, 6) / 12), 'triangle', .16, .15);
            }
            playWin() {
                this.stopBGM();
                this.sfx('victory');
                [523.25,659.25,783.99,1046.5].forEach((note,i)=>setTimeout(()=>this.playBeep(note,'triangle',.26,.14),i*95));
            }
            playLoss() { this.stopBGM(); this.sfx('loss'); }
            toggleBGM() {
                config.bgmEnabled = !config.bgmEnabled;
                localStorage.setItem('gotix_bgm_enabled', String(config.bgmEnabled));
                this.updateMusic();
            }
            startBGM() { this.updateMusic(); }
            stopBGM() { this.fadeTo(0, true); }
            fadeTo(target, pauseAtEnd = false) {
                if (this.fade) clearInterval(this.fade);
                const a = this.music;
                let n = 0, initial = a.volume;
                this.fade = setInterval(() => {
                    n++;
                    a.volume = Math.max(0, Math.min(1, initial + (target - initial) * n / 12));
                    if (n >= 12) {
                        clearInterval(this.fade); this.fade = null;
                        if (pauseAtEnd) a.pause();
                    }
                }, 35);
            }
            updateMusic() {
                const menu = document.getElementById('modal-start-menu');
                const shouldPlay = this.unlocked && config.bgmEnabled && menu && !menu.classList.contains('hidden') && !document.hidden;
                const btn = document.getElementById('btn-bgm');
                if (btn) btn.innerHTML = config.bgmEnabled ? '<i class="fa-solid fa-music text-xs text-amber-600"></i>' : '<i class="fa-solid fa-music text-xs opacity-50"></i>';
                if (shouldPlay) {
                    this.music.play().then(() => this.fadeTo(config.musicVolume ?? .25)).catch(() => {});
                } else this.stopBGM();
            }
        }
        const audio = new SoundFX();

        let activeAnimation = null;
        let lastVisibleMove = null;
        let lastMoveClearTimer = null;
        let particles = [];
        let touchRipples = [];

        const NODES_DEF = [
            { x: 0.27, y: 0.05 }, { x: 0.50, y: 0.05 }, { x: 0.73, y: 0.05 },
            { x: 0.37, y: 0.13 }, { x: 0.50, y: 0.13 }, { x: 0.63, y: 0.13 },
            { x: 0.16, y: 0.22 }, { x: 0.33, y: 0.22 }, { x: 0.50, y: 0.22 }, { x: 0.67, y: 0.22 }, { x: 0.84, y: 0.22 },
            { x: 0.16, y: 0.36 }, { x: 0.33, y: 0.36 }, { x: 0.50, y: 0.36 }, { x: 0.67, y: 0.36 }, { x: 0.84, y: 0.36 },
            { x: 0.16, y: 0.50 }, { x: 0.33, y: 0.50 }, { x: 0.50, y: 0.50 }, { x: 0.67, y: 0.50 }, { x: 0.84, y: 0.50 },
            { x: 0.16, y: 0.64 }, { x: 0.33, y: 0.64 }, { x: 0.50, y: 0.64 }, { x: 0.67, y: 0.64 }, { x: 0.84, y: 0.64 },
            { x: 0.16, y: 0.78 }, { x: 0.33, y: 0.78 }, { x: 0.50, y: 0.78 }, { x: 0.67, y: 0.78 }, { x: 0.84, y: 0.78 },
            { x: 0.37, y: 0.87 }, { x: 0.50, y: 0.87 }, { x: 0.63, y: 0.87 },
            { x: 0.27, y: 0.95 }, { x: 0.50, y: 0.95 }, { x: 0.73, y: 0.95 }
        ];

        const ADJACENCY_LIST = [
            [1, 3], [0, 2, 4], [1, 5],
            [0, 4, 8], [1, 3, 5, 8], [2, 4, 8],
            [7, 11, 12], [6, 8, 12], [3, 4, 5, 7, 9, 12, 13, 14], [8, 10, 14], [9, 14, 15],
            [6, 12, 16], [6, 7, 8, 11, 13, 16, 17, 18], [8, 12, 14, 18], [8, 9, 10, 13, 15, 18, 19, 20], [10, 14, 20],
            [11, 12, 17, 21, 22], [12, 16, 18, 22], [12, 13, 14, 17, 19, 22, 23, 24], [14, 18, 20, 24], [14, 15, 19, 24, 25],
            [16, 22, 26], [16, 17, 18, 21, 23, 26, 27, 28], [18, 22, 24, 28], [18, 19, 20, 23, 25, 28, 29, 30], [20, 24, 30],
            [21, 22, 27], [22, 26, 28], [22, 23, 24, 27, 29, 31, 32, 33], [24, 28, 30], [24, 25, 29],
            [28, 32, 34], [28, 31, 33, 35], [28, 32, 36],
            [31, 35], [32, 34, 36], [33, 35]
        ];

        const THEMES = {
            boards: {
                royal: { line: '#e7c279', shadowLine: '#f9e6b1', nodeFill: '#172d4b', nodeBorder: '#c99b54', ring: '#e6bf76' },
                wooden: { line: '#b45309', shadowLine: '#fef3c7', nodeFill: '#ffffff', nodeBorder: '#92400e', ring: '#d97706' },
                classic: { line: '#166534', shadowLine: '#dcfce7', nodeFill: '#ffffff', nodeBorder: '#14532d', ring: '#15803d' },
                dark: { line: '#334155', shadowLine: '#f1f5f9', nodeFill: '#ffffff', nodeBorder: '#1e293b', ring: '#475569' },
                ivory: { line: '#92400e', shadowLine: '#fffbeb', nodeFill: '#ffffff', nodeBorder: '#b45309', ring: '#d97706' },
                nature: { line: '#065f46', shadowLine: '#f0fdf4', nodeFill: '#ffffff', nodeBorder: '#022c22', ring: '#047857' }
            },
            pieces: {
                red_black: {
                    p1: { top: '#f87171', mid: '#dc2626', dark: '#991b1b', highlight: '#fca5a5' },
                    p2: { top: '#38bdf8', mid: '#0284c7', dark: '#0369a1', highlight: '#bae6fd' }
                },
                gold_silver: {
                    p1: { top: '#facc15', mid: '#ca8a04', dark: '#854d0e', highlight: '#fef08a' },
                    p2: { top: '#94a3b8', mid: '#64748b', dark: '#334155', highlight: '#cbd5e1' }
                },
                crimson_teal: {
                    p1: { top: '#fb7185', mid: '#e11d48', dark: '#9f1239', highlight: '#fecdd3' },
                    p2: { top: '#2dd4bf', mid: '#0d9488', dark: '#115e59', highlight: '#99f6e4' }
                },
                emerald_obsidian: {
                    p1: { top: '#34d399', mid: '#059669', dark: '#065f46', highlight: '#a7f3d0' },
                    p2: { top: '#818cf8', mid: '#4f46e5', dark: '#3730a3', highlight: '#c7d2fe' }
                }
            }
        };

        const I18N = {
            hi: {
                title: "Mindo: 18 गोटी",
                subtitle: "पारंपरिक भारतीय रणनीति खेल",
                changeMode: "मोड बदलें",
                turnYou: "आपकी चाल (लाल)",
                turnComputer: "कंप्यूटर सोच रहा है...",
                turnP1: "खिलाड़ी 1 की चाल",
                turnP2: "खिलाड़ी 2 की चाल",
                you: "आप",
                computer: "कंप्यूटर",
                p1Default: "खिलाड़ी 1",
                p2Default: "खिलाड़ी 2",
                winTitleCongrats: "बधाई हो! आप जीत गए 🎉",
                winTitleLoss: "आप हार गए 💔",
                winTitleP1: "खिलाड़ी 1 की जीत!",
                winTitleP2: "खिलाड़ी 2 की जीत!",
                statusWinPieces: "{winner} ने सभी गोटियाँ काटकर जीत हासिल की!",
                statusWinMoves: "{winner} ने प्रतिद्वंद्वी को पूरी तरह ब्लॉक करके जीत लिया!",
                btnRestart: "नया गेम",
                btnUndo: "चाल वापस लें",
                btnFinish: "बारी समाप्त",
                statusGameOver: "खेल समाप्त!",
                yourTurnStatus: "आपकी चाल",
                opponentTurnStatus: "प्रतिद्वंद्वी की चाल...",
                vsComputer: "कंप्यूटर से खेलें",
                twoPlayersOffline: "दो खिलाड़ी (एक फ़ोन)",
                onlineMultiplayer: "ऑनलाइन मल्टीप्लेयर",
                changeName: "नाम बदलें / लॉगिन",
                subTitleDesc: "पारंपरिक भारतीय रणनीति खेल",
                turnBadge: "चाल",
                loginStatsBtn: "प्रोफ़ाइल",
                sendBtn: "भेजें",
                nicknameLabel: "आपका नाम:",
                statsLabel: "आपके आँकड़े:",
                statPlayed: "कुल खेल",
                statWins: "कुल जीत",
                statLosses: "कुल हार",
                saveProfileBtn: "सेव लॉगिन",
                onlinePlayTitle: "ऑनलाइन मल्टीप्लेयर",
                onlineDesc: "दोस्त के साथ ऑनलाइन 18-गुटी खेलें। नया रूम बनाएं या रूम कोड डालकर जुड़ें:",
                createRoomBtn: "नया रूम बनाएँ",
                randomMatchBtn: "अनजान खिलाड़ी खोजें",
                orDivider: "या फिर",
                joinRoomBtn: "जुड़ें",
                waitingOpponent: "दूसरे खिलाड़ी का इंतज़ार है...",
                shareRoomCode: "आपका रूम कोड:",
                cancelBtn: "रद्द करें",
                moveLogTitle: "चालों का रिकॉर्ड",
                noMovesYet: "कोई चाल रिकॉर्ड नहीं हुई है",
                settingsTitle: "गेम सेटिंग्स",
                languageSettingLabel: "भाषा बदलें",
                gameModeLabel: "गेम मोड",
                aiDiffLabel: "कंप्यूटर की कठिनाई",
                boardThemeLabel: "बोर्ड की थीम",
                pieceColorsLabel: "गोटियों का रंग",
                pieceStyleLabel: "गोटी का स्वरूप",
                applySettingsBtn: "सेटिंग्स लागू करें",
                gotItBtn: "समझ गया",
                homeBtn: "होम",
                newGameBtn: "नया गेम",
                challengeTeaser: "जीत हासिल करके और कॉइन्स कमाएं। जल्द आ रहे हैं दैनिक चैलेंजेस और रिवॉर्ड्स!",
                rulesText: `<b>18 गुटी (Gutika) खेल के मुख्य नियम:</b><br/>
                1. <b>कुल गोटियाँ:</b> खेल में दोनों खिलाड़ियों की 18-18 गोटियाँ बोर्ड पर रखी होती हैं।<br/>
                2. <b>गोटी चाल:</b> प्रत्येक खिलाड़ी अपनी बारी में अपनी एक गोटी को संलग्न खाली स्थान पर चला सकता है।<br/>
                3. <b>गोटी काटना:</b> प्रतिद्वंद्वी की गोटी के ऊपर से कूदकर उसके ठीक पीछे वाले खाली बिंदु पर पहुँचकर गोटी काटी जाती है।<br/>
                4. <b>Multi-Capture:</b> गोटी काटने के बाद यदि आगे और कूदने का मौका हो, तो लगातार गोटियाँ काट सकते हैं।<br/>
                5. <b>जीत:</b> प्रतिद्वंद्वी की सभी गोटियाँ समाप्त करने या ब्लॉक करने पर जीत होती है।`
            },
            en: {
                title: "Mindo: 18 Goti",
                subtitle: "Traditional Strategy Board Game",
                changeMode: "Change Mode",
                turnYou: "Your Turn (Red)",
                turnComputer: "Computer is thinking...",
                turnP1: "Player 1's Turn (Red)",
                turnP2: "Player 2's Turn (Blue)",
                you: "You",
                computer: "Computer",
                p1Default: "Player 1",
                p2Default: "Player 2",
                winTitleCongrats: "Congratulations! You Won 🎉",
                winTitleLoss: "You Lost 💔",
                winTitleP1: "Player 1 Victory!",
                winTitleP2: "Player 2 Victory!",
                statusWinPieces: "{winner} won by capturing all enemy pieces!",
                statusWinMoves: "{winner} won by trapping the opponent!",
                btnRestart: "Restart",
                btnUndo: "चाल वापस लें",
                btnFinish: "Finish Turn",
                statusGameOver: "Game Over!",
                yourTurnStatus: "Your Turn",
                opponentTurnStatus: "Opponent's Turn...",
                vsComputer: "Vs Computer",
                twoPlayersOffline: "2 Players Pass & Play",
                onlineMultiplayer: "Online Multiplayer",
                changeName: "Change Name / Login",
                subTitleDesc: "Traditional Strategy Board Game",
                turnBadge: "TURN",
                loginStatsBtn: "Profile",
                sendBtn: "Send",
                nicknameLabel: "Your Nickname (Nickname):",
                statsLabel: "Player Statistics:",
                statPlayed: "Played",
                statWins: "Wins",
                statLosses: "Losses",
                saveProfileBtn: "Save Profile",
                onlinePlayTitle: "Online Multiplayer",
                onlineDesc: "Play 18 Guti online with friends. Create a room or join via code:",
                createRoomBtn: "Create Room",
                randomMatchBtn: "Find Random Player",
                orDivider: "OR",
                joinRoomBtn: "Join",
                waitingOpponent: "Waiting for opponent...",
                shareRoomCode: "Room Code (Share this):",
                cancelBtn: "Cancel",
                moveLogTitle: "Move History Log",
                noMovesYet: "No moves recorded yet",
                settingsTitle: "Game Settings",
                languageSettingLabel: "Change Language",
                gameModeLabel: "Game Mode",
                aiDiffLabel: "AI Difficulty",
                boardThemeLabel: "Board Theme",
                pieceColorsLabel: "Piece Colors",
                pieceStyleLabel: "Piece View Style",
                applySettingsBtn: "Apply Settings",
                gotItBtn: "Got It",
                homeBtn: "Home",
                newGameBtn: "New Game",
                challengeTeaser: "Earn more coins by winning games. Daily Challenges & Rewards coming soon!",
                rulesText: `<b>18 Guti (Gutika) Rules:</b><br/>
                1. <b>Setup:</b> Each player starts with 18 pieces.<br/>
                2. <b>Movement:</b> Move one piece along valid lines to an adjacent empty node.<br/>
                3. <b>Capture:</b> Jump over an adjacent opponent piece landing directly onto an empty node beyond.<br/>
                4. <b>Multi-Capture:</b> Perform sequential jumps in a single turn if valid jump paths exist.<br/>
                5. <b>Winning:</b> Reduce opponent pieces to 0 or trap them with no legal moves.`
            }
        };

        let canvasWidth = 0;
        let canvasHeight = 0;
        let computedNodes = [];
        let cachedBoardEdges = [];
        const IVORY_BOARD_WIDTH = 1000;
        const IVORY_BOARD_HEIGHT = 1320;
        const IVORY_SIDE_INSET = 105;
        // Pixel centers of the artwork in the same order as NODES_DEF.
        const ivoryBoardRows = [
            [93, [180, 500, 820]], [225, [340, 500, 660]],
            ...[358, 509, 660, 811, 962].map(y => [y, [180, 340, 500, 660, 820]]),
            [1095, [340, 500, 660]], [1227, [180, 500, 820]]
        ];
        const ivoryBoardNodes = ivoryBoardRows.flatMap(([y, columns]) =>
            columns.map(x => ({ x, y }))
        );
        const spotLogo = new Image();
        spotLogo.addEventListener('load', () => render());
        spotLogo.src = '../../icons/mindo-wordmark-compact.png';



        // 1. AUTO-OPTIMIZE CANVAS SIZE FOR DEVICE SCREEN & VIEWPORT
        function resizeCanvas() {
            if (!CANVAS) return;
            const container = document.getElementById('board-box');
            if (!container) return;
            
            const rect = CANVAS.getBoundingClientRect();
            // Sharpen the artwork while bounding the cost of animated redraws.
            const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2,
                Math.sqrt(1800000 / Math.max(1, rect.width * rect.height))));
            
            canvasWidth = rect.width;
            canvasHeight = rect.height;

            CANVAS.width = Math.round(canvasWidth * dpr);
            CANVAS.height = Math.round(canvasHeight * dpr);
            CTX.setTransform(dpr, 0, 0, dpr, 0, 0);

            const baseRadius = Math.min(canvasWidth * 0.026, canvasHeight * 0.024);
            const sidePad = baseRadius * 1.2;
            const topPad = baseRadius * 2.8;
            const bottomPad = baseRadius * 1.3;
            const minX = 0.16, maxX = 0.84, minY = 0.05, maxY = 0.95;
            const safeW = Math.max(1, canvasWidth - sidePad * 2);
            const safeH = Math.max(1, canvasHeight - topPad - bottomPad);
            
            computedNodes = NODES_DEF.map(n => ({
                x: sidePad + ((n.x - minX) / (maxX - minX)) * safeW,
                y: topPad + ((n.y - minY) / (maxY - minY)) * safeH,
                radius: baseRadius
            }));

            if (config.boardTheme === 'royal') {
                const sourceWidth = IVORY_BOARD_WIDTH - 2 * IVORY_SIDE_INSET;
                const scaleX = canvasWidth / sourceWidth;
                const scaleY = canvasHeight / IVORY_BOARD_HEIGHT;
                computedNodes = ivoryBoardNodes.map(node => ({
                    x: (node.x - IVORY_SIDE_INSET) * scaleX,
                    y: node.y * scaleY,
                    radius: Math.min(42 * scaleX, 39 * scaleY)
                }));
            }

            // Cache invariant board connections once per resize, not once per draw.
            cachedBoardEdges = [];
            const edgeKeys = new Set();
            for (let u = 0; u < ADJACENCY_LIST.length; u++) {
                for (const v of ADJACENCY_LIST[u]) {
                    const key = u < v ? `${u}-${v}` : `${v}-${u}`;
                    if (!edgeKeys.has(key)) {
                        edgeKeys.add(key);
                        cachedBoardEdges.push([computedNodes[u], computedNodes[v]]);
                    }
                }
            }
            render();
        }

        // One pending AI action at a time. Human moves stay instantaneous.
        let aiActionTimer = null;
        function scheduleAiAction(action) {
            if (aiActionTimer !== null) clearTimeout(aiActionTimer);
            aiActionTimer = setTimeout(() => {
                aiActionTimer = null;
                if (config.mode !== 'ai' || gameState.gameOver || gameState.turn !== 'P2') return;
                action();
            }, config.aiSpeed);
        }

        function startWithWelcome() {
            if (startingWithWelcome) return;
            startingWithWelcome = true;
            stopTimer();
            clearTimeout(aiActionTimer);
            aiActionTimer = null;
            activeAnimation = null;
            const start = () => {
                startingWithWelcome = false;
                initGame(true);
            };
            if (window.MindoMatchWelcome) window.MindoMatchWelcome.show(start);
            else start();
        }

        function initGame(randomTurn = true) {
            if (aiActionTimer !== null) { clearTimeout(aiActionTimer); aiActionTimer = null; }
            activeAnimation = null;
            lastVisibleMove = null;
            if (lastMoveClearTimer) clearTimeout(lastMoveClearTimer);
            gameState.board = new Array(37).fill(null);
            
            for (let i = 0; i < 18; i++) gameState.board[i] = 'P2';
            for (let i = 19; i < 37; i++) gameState.board[i] = 'P1';

            onlineState.lastAlertTurnKey = null;
            gameState.turn = randomTurn ? (Math.random() < 0.5 ? 'P1' : 'P2') : 'P1';
            gameState.selectedNode = null;
            gameState.legalMoves = [];
            gameState.multiCaptureActive = false;
            gameState.p1Count = 18;
            gameState.p2Count = 18;
            gameState.gameOver = false;
            gameState.history = [];
            gameState.moveLogs = [];
            positionHistory = [];
            recordTurnPosition();

            updateMoveLogUI();
            updateUI();
            startTimer();

            if (!computedNodes || computedNodes.length === 0) {
                resizeCanvas();
            } else {
                render();
            }

            if (config.mode === 'ai' && gameState.turn === 'P2') {
                scheduleAiAction(makeAiMove);
            }
            if (config.mode !== 'online') saveOfflineMatch();
        }

        function startTimer() {
            stopTimer();
            gameState.elapsedSeconds = 0;
            gameState.timerInterval = setInterval(() => {
                if (gameState.gameOver) return;
                gameState.elapsedSeconds++;
            }, 1000);
        }

        const TURN_LIMIT_MS = 120000;
        function isMyTurn() {
            return config.mode === 'online' ? gameState.turn === onlineState.role :
                   config.mode === 'ai' ? gameState.turn === 'P1' : true;
        }
        const turnSpeechToggle = document.getElementById('gotix-turn-speech');
        turnSpeechToggle.checked = localStorage.getItem('gotix_turn_speech') !== 'false';
        turnSpeechToggle.addEventListener('change', () => {
            localStorage.setItem('gotix_turn_speech', String(turnSpeechToggle.checked));
            if (!turnSpeechToggle.checked) window.speechSynthesis?.cancel();
        });
        function notifyTurnIfNeeded() {
            if (gameState.gameOver || !isMyTurn()) return;
            const key = config.mode === 'online'
                ? `${onlineState.roomCode}:${gameState.turn}:${onlineState.turnDeadline}`
                : `${config.mode}:${gameState.turn}:${gameState.moveLogs.length}`;
            if (onlineState.lastAlertTurnKey === key) return;
            onlineState.lastAlertTurnKey = key;
            const el = document.getElementById('gotix-turn-alert');
            if (el) {
                el.textContent = config.lang === 'hi' ? 'आपकी बारी!' : 'YOUR TURN!';
                el.classList.remove('gotix-alert-pop');
                void el.offsetWidth;
                el.classList.add('gotix-alert-pop');
            }
            if (turnSpeechToggle.checked && window.speechSynthesis && window.SpeechSynthesisUtterance) {
                const utterance = new SpeechSynthesisUtterance(el?.textContent || 'Your turn');
                utterance.lang = config.lang === 'hi' ? 'hi-IN' : 'en-IN';
                utterance.rate = .95;
                window.speechSynthesis.speak(utterance);
                return;
            }
            audio.playBeep(820, 'sine', .13, .13);
            setTimeout(() => audio.playBeep(1060, 'sine', .16, .11), 160);
        }
        // Compact online HUD: all persistent match indicators live in player rows.
        // The opponent's connectivity cannot be inferred from this device's navigator.onLine.
        function updateCompactOnlineHud() {
            const online = config.mode === 'online';
            for (const role of ['P1', 'P2']) {
                const key = role.toLowerCase();
                const meta = document.getElementById(`gotix-meta-${key}`);
                if (!meta) continue;
                meta.classList.toggle('hidden', !online);
                document.getElementById(`gotix-to-${key}`).textContent = `${Math.min(3, Math.max(0, Number(onlineState.timeoutCounts?.[role]) || 0))}/3`;
                const net = document.getElementById(`gotix-net-${key}`);
                const mine = onlineState.role === role;
                net.className = 'gotix-net ' + (mine ? (navigator.onLine === false ? 'gotix-net-offline' : 'gotix-net-local') : 'gotix-net-unknown');
                net.title = mine ? (navigator.onLine === false ? 'Device offline' : 'Device network available (server not verified)') : 'Opponent connection not verified';
                const clock = document.getElementById(`gotix-clock-${key}`);
                const showClock = online && !gameState.gameOver && gameState.turn === role;
                clock.classList.toggle('hidden', !showClock);
                if (showClock) {
                    const sec = Math.max(0, Number(onlineState.moveTimer) || 0);
                    clock.textContent = `${String(Math.floor(sec / 60)).padStart(2,'0')}:${String(sec % 60).padStart(2,'0')}`;
                    clock.classList.toggle('gotix-clock-urgent', sec <= 10);
                }
            }
            document.querySelector('.gotix-warning-row')?.classList.toggle('hidden', true);
            // Status text is useful for non-online modes; online timer is already in the player row.
            document.getElementById('status-message')?.classList.toggle('gotix-online-status-hidden', online);
        }
        function updateTurnWarnings() {
            const warning = document.getElementById('gotix-countdown-warning');
            const indicator = document.getElementById('gotix-timeout-count');
            if (indicator) {
                const ownRole = config.mode === 'online' ? onlineState.role : gameState.turn;
                const count = onlineState.timeoutCounts[ownRole] || 0;
                indicator.textContent = config.mode === 'online' ?
                    (config.lang === 'hi' ? `समय चेतावनी: ${count}/3` : `Timeouts: ${count}/3`) : '';
            }
            if (!warning) return;
            const show = config.mode === 'online' && !gameState.gameOver && isMyTurn() && onlineState.moveTimer <= 10 && onlineState.moveTimer > 0;
            warning.classList.toggle('hidden', !show);
            warning.classList.toggle('gotix-countdown-urgent', show && onlineState.moveTimer <= 5);
            if (show) warning.textContent = config.lang === 'hi' ? `जल्दी चाल चलें! ${onlineState.moveTimer}` : `PLAY NOW! ${onlineState.moveTimer}`;
            if (show && onlineState.lastTickSecond !== onlineState.moveTimer) {
                onlineState.lastTickSecond = onlineState.moveTimer;
                if (onlineState.moveTimer <= 5) audio.playTimerWarning();
            }
        }
        function stopTimer() {
            if (gameState.timerInterval) clearInterval(gameState.timerInterval);
            if (onlineState.turnInterval) clearInterval(onlineState.turnInterval);
            if (onlineState.syncInterval) clearInterval(onlineState.syncInterval);
        }

        function getLegalMovesForPiece(fromNode, board, player, captureOnly = false) {
            const moves = [];
            const neighbors = ADJACENCY_LIST[fromNode];
            const enemy = player === 'P1' ? 'P2' : 'P1';

            neighbors.forEach(adj => {
                if (!board[adj] && !captureOnly) {
                    moves.push({ fromNode, targetNode: adj, capturedNode: null });
                } else if (board[adj] === enemy) {
                    const jumpNeighbors = ADJACENCY_LIST[adj];
                    jumpNeighbors.forEach(target => {
                        if (!board[target] && isStraightOrDiagonalLine(fromNode, adj, target)) {
                            moves.push({ fromNode, targetNode: target, capturedNode: adj });
                        }
                    });
                }
            });

            return moves;
        }

        function isStraightOrDiagonalLine(n1, n2, n3) {
            const p1 = NODES_DEF[n1];
            const p2 = NODES_DEF[n2];
            const p3 = NODES_DEF[n3];

            const dx1 = p2.x - p1.x;
            const dy1 = p2.y - p1.y;
            const dx2 = p3.x - p2.x;
            const dy2 = p3.y - p2.y;

            const cross = dx1 * dy2 - dy1 * dx2;
            const dot = dx1 * dx2 + dy1 * dy2;

            return Math.abs(cross) < 0.004 && dot > 0;
        }

        function getAllPlayerMoves(board, player) {
            let moves = [];
            for (let i = 0; i < 37; i++) {
                if (board[i] === player) {
                    moves = moves.concat(getLegalMovesForPiece(i, board, player, false));
                }
            }
            return moves;
        }

        function spawnCaptureBurst(x, y, count) {
            const layer = document.getElementById('floating-effects-layer');
            if (layer) {
                const el = document.createElement('div');
                el.className = 'floating-capture-text';
                el.style.left = `${x - 20}px`;
                el.style.top = `${y - 20}px`;
                el.textContent = config.lang === 'hi' ? `कैप्चर ×${count}` : `Capture ×${count}`;
                layer.appendChild(el);
                setTimeout(() => el.remove(), 900);
            }
        }

        function spawnVictoryParticles() {
            const colorList = ['#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#ec4899', '#8b5cf6'];
            for (let i = 0; i < 60; i++) {
                particles.push({
                    x: Math.random() * canvasWidth,
                    y: Math.random() * canvasHeight * 0.3,
                    vx: (Math.random() - 0.5) * 6,
                    vy: Math.random() * 3 + 1,
                    radius: Math.random() * 4 + 2,
                    color: colorList[Math.floor(Math.random() * colorList.length)],
                    alpha: 1.0,
                    decay: Math.random() * 0.015 + 0.005
                });
            }
        }

        function render() {
            if (!CTX || !computedNodes || computedNodes.length === 0) return;
            CTX.clearRect(0, 0, canvasWidth, canvasHeight);

            const isFlipped = config.mode === 'online' && onlineState.role === 'P2'; // v16: each online player sees own pieces at bottom; fixed throughout match
            
            CTX.save();
            if (isFlipped) {
                CTX.translate(canvasWidth, canvasHeight);
                CTX.rotate(Math.PI);
            }

            const theme = THEMES.boards[config.boardTheme] || THEMES.boards.wooden;

            const royalBoard = config.boardTheme === 'royal';
            const lineWidth = Math.max(1.6, computedNodes[0].radius * .17);
            CTX.lineCap = 'round';
            CTX.beginPath();
            for (const [p1, p2] of cachedBoardEdges) {
                CTX.moveTo(p1.x, p1.y);
                CTX.lineTo(p2.x, p2.y);
            }
            if (royalBoard) {
                CTX.strokeStyle = '#07111f';
                CTX.lineWidth = lineWidth + 2;
                CTX.stroke();
            }
            CTX.lineWidth = lineWidth;
            CTX.strokeStyle = royalBoard ? '#e2be7e' : theme.line;
            CTX.stroke();

            touchRipples.forEach((rip, index) => {
                rip.radius += 1.8;
                rip.alpha -= 0.04;
                if (rip.alpha <= 0) {
                    touchRipples.splice(index, 1);
                } else {
                    CTX.beginPath();
                    CTX.arc(rip.x, rip.y, rip.radius, 0, Math.PI * 2);
                    CTX.strokeStyle = `rgba(217, 119, 6, ${rip.alpha})`;
                    CTX.lineWidth = 2;
                    CTX.stroke();
                }
            });

            // Keep the socket visible at the base of a piece without competing with it.
            const centerIndex = Math.floor(computedNodes.length / 2);
            computedNodes.forEach((node, idx) => {
                const nodeR = node.radius * (royalBoard ? .77 : .95);
                const center = idx === centerIndex;
                const occupant = gameState.board[idx];
                const colors = THEMES.pieces[config.pieceTheme] || THEMES.pieces.red_black;

                CTX.beginPath();
                CTX.arc(node.x, node.y, nodeR, 0, Math.PI * 2);
                CTX.fillStyle = royalBoard ? (center && !occupant ? '#f2deb5' : '#152d45') : occupant ? (occupant === 'P1' ? colors.p1.mid : colors.p2.mid) : theme.nodeFill;
                CTX.fill();
                CTX.lineWidth = Math.max(1.1, nodeR * .13);
                CTX.strokeStyle = royalBoard ? '#debb7a' : occupant ? (occupant === 'P1' ? colors.p1.dark : colors.p2.dark) : theme.nodeBorder;
                CTX.stroke();
                if (royalBoard && center && !occupant && spotLogo.naturalWidth) {
                    CTX.save();
                    CTX.translate(node.x, node.y);
                    if (isFlipped) CTX.rotate(Math.PI);
                    CTX.drawImage(spotLogo, -nodeR * .83, -nodeR * .24, nodeR * 1.66, nodeR * .48);
                    CTX.restore();
                }

            });

            // Brief visual trail for the most recent move. This does not change game rules.
            if (lastVisibleMove && performance.now() < lastVisibleMove.until) {
                const trail = lastVisibleMove;
                const start = computedNodes[trail.from];
                const finish = computedNodes[trail.to];
                if (start && finish) {
                    CTX.save();
                    CTX.strokeStyle = trail.capture ? '#ffba62' : '#f5d77e';
                    CTX.lineWidth = Math.max(3, finish.radius * .22);
                    CTX.setLineDash([7, 5]);
                    CTX.beginPath();
                    CTX.moveTo(start.x, start.y);
                    CTX.lineTo(finish.x, finish.y);
                    CTX.stroke();
                    CTX.setLineDash([]);
                    CTX.beginPath();
                    CTX.arc(finish.x, finish.y, finish.radius * 1.06, 0, Math.PI * 2);
                    CTX.lineWidth = 3;
                    CTX.stroke();
                    CTX.restore();
                }
            }

            // Moves highlights
            gameState.legalMoves.forEach(m => {
                const node = computedNodes[m.targetNode];
                CTX.beginPath();
                CTX.arc(node.x, node.y, node.radius * .94, 0, Math.PI * 2);
                CTX.fillStyle = m.capturedNode !== null ? 'rgba(244, 75, 75, .42)' : 'rgba(46, 230, 153, .32)';
                if (config.boardTheme === 'royal') {
                    CTX.shadowColor = m.capturedNode !== null ? '#fb7185' : '#34d399';
                    CTX.shadowBlur = 0;
                }
                CTX.fill();
                CTX.lineWidth = 1.6;
                CTX.strokeStyle = m.capturedNode !== null ? '#ef4444' : '#22c55e';
                CTX.stroke();
                CTX.shadowBlur = 0;
            });

            if (gameState.selectedNode !== null) {
                const node = computedNodes[gameState.selectedNode];
                CTX.beginPath();
                CTX.arc(node.x, node.y, node.radius * 1.04, 0, Math.PI * 2);
                CTX.fillStyle = gameState.turn === 'P1' ? 'rgba(239, 68, 68, 0.35)' : 'rgba(2, 132, 199, 0.35)';
                CTX.fill();
                CTX.lineWidth = 2;
                CTX.strokeStyle = config.boardTheme === 'royal' ? '#ffe3a0' : (gameState.turn === 'P1' ? '#ef4444' : '#0284c7');
                if (config.boardTheme === 'royal') {
                    const pulse = .5 + .5 * Math.sin(performance.now()/230);
                    CTX.lineWidth = 1.4 + pulse*.5;
                    CTX.shadowColor = '#f8cf7e';
                    CTX.shadowBlur = 0;
                }
                CTX.stroke();
                CTX.shadowBlur = 0;
            }

            const colors = THEMES.pieces[config.pieceTheme] || THEMES.pieces.red_black;
            gameState.board.forEach((piece, idx) => {
                if (!piece) return;
                if (activeAnimation && (activeAnimation.remote ? activeAnimation.toNode === idx : activeAnimation.fromNode === idx)) return;

                if (config.pieceStyle === 'vertical') {
                    drawUprightVerticalPiece(computedNodes[idx].x, computedNodes[idx].y, computedNodes[idx].radius, piece, colors, isFlipped);
                } else {
                    drawUprightSpherePiece(computedNodes[idx].x, computedNodes[idx].y, computedNodes[idx].radius, piece, colors, isFlipped);
                }
            });

            let completedMoveCallback = null;
            if (activeAnimation) {
                // Time-based movement: consistent speed even when the device drops frames.
                const elapsed = performance.now() - activeAnimation.startedAt;
                const t = Math.min(1, elapsed / activeAnimation.durationMs);
                activeAnimation.progress = t * t * (3 - 2 * t);
                
                const curX = activeAnimation.startPos.x + (activeAnimation.endPos.x - activeAnimation.startPos.x) * activeAnimation.progress;
                const curY = activeAnimation.startPos.y + (activeAnimation.endPos.y - activeAnimation.startPos.y) * activeAnimation.progress;
                
                if (config.pieceStyle === 'vertical') {
                    drawUprightVerticalPiece(curX, curY, computedNodes[activeAnimation.fromNode].radius, activeAnimation.piece, colors, isFlipped);
                } else {
                    drawUprightSpherePiece(curX, curY, computedNodes[activeAnimation.fromNode].radius, activeAnimation.piece, colors, isFlipped);
                }

                if (activeAnimation.progress >= 1) {
                    const callback = activeAnimation.onComplete;
                    activeAnimation = null;
                    completedMoveCallback = callback;
                }
            }

            for (let idx = particles.length - 1; idx >= 0; idx--) {
                const p = particles[idx];
                p.x += p.vx;
                p.y += p.vy;
                p.vy += 0.25;
                p.alpha -= p.decay;
                if (p.alpha <= 0) {
                    particles.splice(idx, 1);
                } else {
                    CTX.beginPath();
                    CTX.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                    CTX.fillStyle = p.color;
                    CTX.globalAlpha = Math.max(0, p.alpha);
                    CTX.fill();
                    CTX.globalAlpha = 1.0;
                }
            }

            CTX.restore();

            // Never call finalizeMove/render recursively while the P2 board transform is active.
            if (completedMoveCallback) {
                completedMoveCallback();
                return;
            }
            if (activeAnimation || particles.length > 0 || touchRipples.length > 0 || false) {
                requestAnimationFrame(render);
            }
        }

        // v17: draw every piece in screen coordinates, outside the rotated board transform.
        // This prevents upside-down artwork during opponent moves / snapshot redraws.
        // The board geometry itself still rotates once for the joining player.
        function drawScreenUprightPiece(x, y, r, pieceType, colors, isFlipped, vertical) {
            CTX.save();
            if (isFlipped) {
                CTX.setTransform(CANVAS.width / canvasWidth, 0, 0, CANVAS.height / canvasHeight, 0, 0);
                x = canvasWidth - x;
                y = canvasHeight - y;
            }
            if (vertical) draw3DVerticalPiece(x, y, r, pieceType, colors);
            else draw3DPiece(x, y, r, pieceType, colors);
            CTX.restore();
        }
        function drawUprightSpherePiece(x, y, r, pieceType, colors, isFlipped) {
            drawScreenUprightPiece(x, y, r, pieceType, colors, isFlipped, false);
        }
        function drawUprightVerticalPiece(x, y, r, pieceType, colors, isFlipped) {
            drawScreenUprightPiece(x, y, r, pieceType, colors, isFlipped, true);
        }

        function draw3DPiece(x, y, r, pieceType, colors) {
            const pal = pieceType === 'P1' ? colors.p1 : colors.p2;

            CTX.beginPath();
            CTX.ellipse(x + 2, y + r * 0.7, r * 0.85, r * 0.4, 0, 0, Math.PI * 2);
            CTX.fillStyle = 'rgba(0, 0, 0, 0.25)';
            CTX.fill();

            const grad = CTX.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.08, x, y, r * 0.9);
            grad.addColorStop(0, pal.top);
            grad.addColorStop(0.6, pal.mid);
            grad.addColorStop(1, pal.dark);

            CTX.beginPath();
            CTX.arc(x, y, r * 0.88, 0, Math.PI * 2);
            CTX.fillStyle = grad;
            CTX.fill();
            CTX.lineWidth = 1.5;
            CTX.strokeStyle = pal.dark;
            CTX.stroke();
        }


        function draw3DVerticalPiece(x, y, r, pieceType, colors) {
            const pal = pieceType === 'P1' ? colors.p1 : colors.p2;
            CTX.save();
            CTX.translate(x, y);
            CTX.scale(r, r);

            const metal = CTX.createLinearGradient(-.9, 0, .9, 0);
            metal.addColorStop(0, pal.dark);
            metal.addColorStop(.27, pal.mid);
            metal.addColorStop(.45, pal.top);
            metal.addColorStop(.69, pal.mid);
            metal.addColorStop(1, pal.dark);
            CTX.lineWidth = .095;
            CTX.strokeStyle = '#101722';
            CTX.lineJoin = 'round';

            CTX.beginPath();
            CTX.ellipse(.10, .24, .98, .32, 0, 0, Math.PI * 2);
            CTX.fillStyle = '#07101e8c';
            CTX.fill();

            CTX.beginPath();
            CTX.moveTo(-.84, .02);
            CTX.bezierCurveTo(-.84, -.21, -.60, -.35, -.49, -.41);
            CTX.bezierCurveTo(-.33, -.62, -.36, -.85, -.43, -1.05);
            CTX.lineTo(.43, -1.05);
            CTX.bezierCurveTo(.36, -.85, .33, -.62, .49, -.41);
            CTX.bezierCurveTo(.60, -.35, .84, -.21, .84, .02);
            CTX.lineTo(.84, .18);
            CTX.bezierCurveTo(.66, .53, -.66, .53, -.84, .18);
            CTX.closePath();
            CTX.fillStyle = metal;
            CTX.fill();
            CTX.stroke();

            CTX.beginPath();
            CTX.moveTo(-.69, .14);
            CTX.bezierCurveTo(-.4, .34, .31, .38, .69, .14);
            CTX.strokeStyle = pal.top;
            CTX.lineWidth = .065;
            CTX.stroke();

            CTX.beginPath();
            CTX.ellipse(0, -.99, .48, .14, 0, 0, Math.PI * 2);
            CTX.fillStyle = metal;
            CTX.fill();
            CTX.strokeStyle = '#101722';
            CTX.stroke();

            const head = CTX.createRadialGradient(-.19, -1.61, .03, 0, -1.42, .59);
            head.addColorStop(0, pal.top);
            head.addColorStop(.56, pal.mid);
            head.addColorStop(1, pal.dark);
            CTX.beginPath();
            CTX.arc(0, -1.45, .53, 0, Math.PI * 2);
            CTX.fillStyle = head;
            CTX.fill();
            CTX.lineWidth = .095;
            CTX.stroke();
            CTX.restore();
        }

        function executeMove(fromNode, move) {
            // Both human and computer pieces slide visibly over 620ms; rules and turn handling remain unchanged.
            // Logic and Firebase sync still run through the original finalizeMove path.
            if (gameState.gameOver || activeAnimation) return;
            if (config.mode === 'ai' && gameState.turn === 'P1' && !gameState.multiCaptureActive) {
                gameState.history.push(JSON.parse(JSON.stringify({
                    board: gameState.board, turn: gameState.turn,
                    p1Count: gameState.p1Count, p2Count: gameState.p2Count,
                    moveLogs: gameState.moveLogs, elapsedSeconds: gameState.elapsedSeconds, positionCount: positionHistory.length
                })));
            }
            const from = computedNodes[fromNode];
            const to = computedNodes[move.targetNode];
            if (!from || !to) { finalizeMove(fromNode, move); return; }
            activeAnimation = {
                fromNode, piece: gameState.turn, startedAt: performance.now(),
                durationMs: 620, progress: 0,
                startPos: { x: from.x, y: from.y },
                endPos: { x: to.x, y: to.y },
                onComplete: () => finalizeMove(fromNode, move)
            };
            render();
        }

        function finalizeMove(fromNode, move) {
            lastVisibleMove = {
                from: fromNode, to: move.targetNode,
                capture: move.capturedNode !== null,
                until: performance.now() + 2200
            };
            if (lastMoveClearTimer) clearTimeout(lastMoveClearTimer);
            lastMoveClearTimer = setTimeout(() => {
                lastVisibleMove = null;
                render();
            }, 2220);
            const playerTag = gameState.turn === 'P1' ? 'P1' : 'P2';
            const actionSymbol = move.capturedNode !== null ? '✕' : '➔';
            const logEntry = `${playerTag}: ${fromNode} ${actionSymbol} ${move.targetNode}`;
            gameState.moveLogs.unshift(logEntry);
            updateMoveLogUI();

            gameState.board[move.targetNode] = gameState.turn;
            gameState.board[fromNode] = null;

            let captured = false;
            if (move.capturedNode !== null) {
                const capNode = move.capturedNode;
                gameState.board[capNode] = null;
                if (gameState.turn === 'P1') gameState.p2Count--;
                else gameState.p1Count--;
                captured = true;

                chainCaptures = gameState.multiCaptureActive ? chainCaptures + 1 : 1;
                spawnCaptureBurst(computedNodes[capNode].x, computedNodes[capNode].y, chainCaptures);
                audio.playCapture(config.mode === 'online' ? gameState.turn === onlineState.role : (config.mode === 'ai' ? gameState.turn === 'P1' : true), chainCaptures);
            } else {
                audio.playMove();
            }

            if (checkWin()) { 

                return; 
            }

            if (captured) {
                const furtherCaptures = getLegalMovesForPiece(move.targetNode, gameState.board, gameState.turn, true);
                if (furtherCaptures.length > 0) {
                    gameState.multiCaptureActive = true;
                    gameState.selectedNode = move.targetNode;
                    gameState.legalMoves = furtherCaptures;

                    saveOfflineMatch();
                    updateUI();
                    render();

                    if (config.mode === 'ai' && gameState.turn === 'P2') {
                        scheduleAiAction(() => {
                            if (!gameState.multiCaptureActive || gameState.gameOver) return;
                            const options = gameState.legalMoves;
                            if (options.length) {
                                const next = options[Math.floor(Math.random() * options.length)];
                                executeMove(gameState.selectedNode, next);
                            }
                        });
                    }
                    return;
                }
            }

            endTurn();
        }

        function endTurn() {
            chainCaptures = 0;
            gameState.multiCaptureActive = false;
            gameState.selectedNode = null;
            gameState.legalMoves = [];

            gameState.turn = gameState.turn === 'P1' ? 'P2' : 'P1';

            if (checkWin()) {

                return;
            }

            if (config.mode !== 'online' && recordTurnPosition() >= repetitionLimit) {
                const winner = repetitionWinner(gameState.board);
                triggerWin(winner, winner ? 'repetitionPieces' : 'repetition');
                return;
            }

            updateUI();
            render();
            if (config.mode !== 'online') { saveOfflineMatch(); notifyTurnIfNeeded(); }
            


            if (config.mode === 'ai' && gameState.turn === 'P2') {
                scheduleAiAction(makeAiMove);
            }
        }

        function checkWin() {
            if (gameState.p2Count === 0) {
                triggerWin('P1', 'pieces');
                return true;
            }
            if (gameState.p1Count === 0) {
                triggerWin('P2', 'pieces');
                return true;
            }

            const p1Moves = getAllPlayerMoves(gameState.board, 'P1');
            const p2Moves = getAllPlayerMoves(gameState.board, 'P2');

            if (gameState.turn === 'P1' && p1Moves.length === 0) {
                triggerWin('P2', 'moves');
                return true;
            }
            if (gameState.turn === 'P2' && p2Moves.length === 0) {
                triggerWin('P1', 'moves');
                return true;
            }

            return false;
        }

        // 2. WINNER CONGRATS & LOSER YOU LOST CUSTOM MESSAGES & STATS UPDATING
        function triggerWin(winner, type) {
            if (gameState.gameOver && document.getElementById('modal-win').classList.contains('hidden') === false) return;
            gameState.gameOver = true;
            if (config.mode !== 'online') clearOfflineSave();
            if (config.mode === 'online') {
                onlineState.resultWinner = winner;
                onlineState.resultReason = type;
                onlineState.resultRecorded = true;
            }
            stopTimer();

            const isDraw = type === 'repetition';
            userStats.played++;

            let isUserWinner = false;
            if (config.mode === 'ai') {
                isUserWinner = (winner === 'P1');
            } else if (config.mode === 'online') {
                isUserWinner = (winner === onlineState.role);
            } else {
                isUserWinner = (winner === 'P1');
            }

            if (isDraw) {
                userStats.draws = (userStats.draws || 0) + 1;
            } else if (isUserWinner) {
                userStats.wins++;
                userStats.coins += 50;
                userStats.xp += 25;
                audio.playWin();
                spawnVictoryParticles();
            } else {
                userStats.losses++;
                userStats.coins = Math.max(0, userStats.coins - 10);
                audio.playLoss();
            }

            if (config.mode === 'ai' && !isDraw) {
                try { window.GOTIXProfile?.record('gotix18', isUserWinner ? 'win' : 'loss', 'gotix18-' + Date.now() + '-' + Math.random().toString(36).slice(2)); }
                catch (error) { console.warn('Shared match statistics unavailable', error); }
            }
            localStorage.setItem('gutika_stats', JSON.stringify(userStats));
            try {
                const historyKey = 'gotix18_match_history';
                const history = JSON.parse(localStorage.getItem(historyKey) || '[]');
                history.unshift({ date: new Date().toISOString(), mode: config.mode, result: isDraw ? 'draw' : isUserWinner ? 'win' : 'loss', reason: type });
                localStorage.setItem(historyKey, JSON.stringify(history.slice(0, 50)));
            } catch (error) { console.warn('Local match history could not be saved', error); }
            updateProfileModalUI();

            const lang = I18N[config.lang];
            const modal = document.getElementById('modal-win');
            const iconWrapper = document.getElementById('win-icon-wrapper');
            const iconEl = document.getElementById('win-icon');
            const winTitleEl = document.getElementById('win-title');
            const winSubtitleEl = document.getElementById('win-subtitle');
            const winCardBox = document.getElementById('win-card-box');

            if (isDraw) {
                winTitleEl.innerText = config.lang === 'hi' ? 'मैच ड्रॉ' : 'Draw by Repetition';
                winSubtitleEl.innerText = config.lang === 'hi'
                    ? 'बोर्ड की वही स्थिति और वही बारी पाँच बार आई।'
                    : 'The same position occurred five times and both players have the same number of pieces.';
                iconWrapper.className = 'w-16 h-16 mx-auto mb-3 rounded-full bg-amber-100 border-2 border-amber-400 flex items-center justify-center text-amber-600 text-3xl';
                iconEl.className = 'fa-solid fa-arrows-rotate';
                winCardBox.className = 'bg-white border-2 border-amber-500 rounded-3xl max-w-sm w-full p-6 text-center text-slate-800 shadow-2xl relative overflow-hidden animate-fade-in';
            } else if (config.mode === 'pvp') {
                const winnerName = winner === 'P1' ? (config.username || 'Player 1') : (config.p2Name || 'Player 2');
                winTitleEl.innerText = winner === 'P1' ? lang.winTitleP1 : lang.winTitleP2;
                winSubtitleEl.innerText = type === 'pieces' 
                    ? lang.statusWinPieces.replace('{winner}', winnerName)
                    : lang.statusWinMoves.replace('{winner}', winnerName);
                iconWrapper.className = "w-16 h-16 mx-auto mb-3 rounded-full bg-amber-100 border-2 border-amber-400 flex items-center justify-center text-amber-600 text-3xl";
                iconEl.className = "fa-solid fa-trophy";
            } else if (isUserWinner) {
                winTitleEl.innerText = lang.winTitleCongrats;
                winSubtitleEl.innerText = config.lang === 'hi' 
                    ? "शानदार रणनीति! आपने प्रतिद्वंद्वी को हराकर विजय प्राप्त की। (+50 Coins 🪙)" 
                    : "Outstanding Strategy! You defeated your opponent. (+50 Coins 🪙)";
                iconWrapper.className = "w-16 h-16 mx-auto mb-3 rounded-full bg-amber-100 border-2 border-amber-400 flex items-center justify-center text-amber-600 text-3xl animate-bounce";
                iconEl.className = "fa-solid fa-crown text-amber-500";
                winCardBox.className = "bg-white border-2 border-amber-500 rounded-3xl max-w-sm w-full p-6 text-center text-slate-800 shadow-2xl relative overflow-hidden animate-fade-in";
            } else {
                winTitleEl.innerText = lang.winTitleLoss;
                winSubtitleEl.innerText = config.lang === 'hi' 
                    ? "आप यह मुकाबला हार गए। निराश न हों, अगली बार बेहतर प्रयास करें!" 
                    : "You lost this match. Don't give up, try again!";
                iconWrapper.className = "w-16 h-16 mx-auto mb-3 rounded-full bg-red-100 border-2 border-red-400 flex items-center justify-center text-red-600 text-3xl";
                iconEl.className = "fa-solid fa-face-frown text-red-500";
                winCardBox.className = "bg-white border-2 border-red-500 rounded-3xl max-w-sm w-full p-6 text-center text-slate-800 shadow-2xl relative overflow-hidden animate-fade-in";
            }

            if (type === 'repetitionPieces') {
                const counts = gameState.p1Count + '–' + gameState.p2Count;
                winSubtitleEl.innerText = config.lang === 'hi'
                    ? 'वही स्थिति पाँच बार आई। विजेता की ज़्यादा गोटियाँ बची थीं (' + counts + ')।'
                    : 'The position repeated five times. The winner had more pieces remaining (' + counts + ').';
            }

            const resultDetails = document.getElementById('gotix-result-details');
            if (resultDetails) {
                const reasons = config.lang === 'hi'
                    ? {timeout:'तीसरी बार समय समाप्त',forfeit:'खिलाड़ी ने मैच छोड़ा',pieces:'सभी गोटियाँ कट गईं',moves:'कोई वैध चाल नहीं',repetition:'स्थिति पाँच बार दोहराई गई',repetitionPieces:'स्थिति पाँच बार दोहराई गई, ज़्यादा गोटियाँ बचीं'}
                    : {timeout:'Third timeout',forfeit:'Player exited',pieces:'All pieces captured',moves:'No legal moves',repetition:'Fivefold repetition, equal pieces',repetitionPieces:'Fivefold repetition, more pieces remaining'};
                const myRole = config.mode === 'online' ? onlineState.role : 'P1';
                const myCaptures = myRole === 'P1' ? 18-gameState.p2Count : 18-gameState.p1Count;
                const enemyCaptures = myRole === 'P1' ? 18-gameState.p1Count : 18-gameState.p2Count;
                const myTimeouts = onlineState.timeoutCounts?.[myRole] || 0;
                resultDetails.textContent = config.lang === 'hi'
                    ? `कारण: ${reasons[type] || 'मैच समाप्त'} | आपकी काटी गोटियाँ: ${myCaptures} | प्रतिद्वंद्वी की काटी गोटियाँ: ${enemyCaptures}` + (config.mode === 'online' ? ` | आपका टाइमआउट: ${myTimeouts}/3` : '')
                    : `Reason: ${reasons[type] || 'Match finished'} | Your captures: ${myCaptures} | Opponent captures: ${enemyCaptures}` + (config.mode === 'online' ? ` | Your timeouts: ${myTimeouts}/3` : '');
            }
            modal.classList.remove('hidden');
            updateUI();
            render();
        }

        function updateMoveLogUI() {
            const logList = document.getElementById('log-list');
            const lang = I18N[config.lang];
            if (gameState.moveLogs.length === 0) {
                logList.innerHTML = `<p class="text-slate-400 text-center py-4">${lang.noMovesYet}</p>`;
                return;
            }
            logList.innerHTML = gameState.moveLogs.map(item => `
                <div class="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 flex justify-between items-center text-slate-800">
                    <span>${item}</span>
                </div>
            `).join('');
        }

        // 4. USER PROFILE & STATISTICS DASHBOARD UI
        function updateProfileModalUI() {
            const lblUsername = document.getElementById('lbl-username');
            if (lblUsername) lblUsername.innerText = config.username;
            
            const inputUsername = document.getElementById('input-username');
            if (inputUsername) inputUsername.value = config.username;
            
            const menuPlayerLbl = document.getElementById('txt-menu-player');
            if (menuPlayerLbl) menuPlayerLbl.innerText = config.username;

            const menuPointsLbl = document.getElementById('txt-menu-points');
            if (menuPointsLbl) menuPointsLbl.innerText = String(userStats.coins ?? 0);
            
            const elPlayed = document.getElementById('stat-played');
            if (elPlayed) elPlayed.innerText = userStats.played;
            
            const elWins = document.getElementById('stat-wins');
            if (elWins) elWins.innerText = userStats.wins;
            
            const elLosses = document.getElementById('stat-losses');
            if (elLosses) elLosses.innerText = userStats.losses;

            const elCoins = document.getElementById('stat-coins');
            if (elCoins) elCoins.innerText = userStats.coins;

            const totalWinRate = userStats.played > 0 ? Math.round((userStats.wins / userStats.played) * 100) : 0;
            const elWinRate = document.getElementById('stat-winrate');
            if (elWinRate) elWinRate.innerText = `${config.lang === 'hi' ? 'जीत प्रतिशत' : 'Win Rate'}: ${totalWinRate}%`;

            const currentLvl = Math.floor(userStats.xp / 50) + 1;
            const elXp = document.getElementById('stat-xp');
            if (elXp) elXp.innerText = `Lvl ${currentLvl}`;
        }

        function makeAiMove() {
            if (gameState.gameOver || gameState.turn !== 'P2') return;

            let allMoves = getAllPlayerMoves(gameState.board, 'P2');
            if (allMoves.length === 0) return;

            let selectedMove = null;
            if (config.aiDiff === 'easy') {
                selectedMove = allMoves[Math.floor(Math.random() * allMoves.length)];
            } else if (config.aiDiff === 'medium') {
                let captures = allMoves.filter(m => m.capturedNode !== null);
                selectedMove = captures.length > 0 ? captures[Math.floor(Math.random() * captures.length)] : allMoves[Math.floor(Math.random() * allMoves.length)];
            } else {
                selectedMove = chooseHardMove(gameState.board, allMoves, positionHistory);
            }
            if (!selectedMove) selectedMove = allMoves[Math.floor(Math.random() * allMoves.length)];
            executeMove(selectedMove.fromNode, selectedMove);
        }

        function chooseHardMove(board, moves, history) {
            const counts = new Map();
            for (const key of history) counts.set(key, (counts.get(key) || 0) + 1);

            // A quiet reversal restores the computer's layout from before its previous move.
            const previousAiPosition = history.at(-3)?.startsWith('P2:') ? history.at(-3).slice(3) : null;
            let bestMove = null;
            let bestRank = null;

            for (const move of moves) {
                const next = board.slice();
                next[move.fromNode] = null;
                next[move.targetNode] = 'P2';
                if (move.capturedNode !== null) next[move.capturedNode] = null;

                const key = positionKey(next, 'P1');
                const seen = counts.get(key) || 0;
                const reversal = move.capturedNode === null && previousAiPosition !== null &&
                    next.every((piece, index) => (piece === 'P2') === (previousAiPosition[index] === '2'));
                const endsByRepetition = seen >= repetitionLimit - 1 && move.capturedNode === null &&
                    getAllPlayerMoves(next, 'P1').length > 0;
                const value = endsByRepetition
                    ? Math.sign(evaluateBoard(next)) * 1000
                    : minimax(next, 3, -Infinity, Infinity, false);
                const mobilePieces = new Set(getAllPlayerMoves(next, 'P2').map(candidate => candidate.fromNode)).size;
                const rank = [value, -seen, reversal ? -1 : 0, mobilePieces];

                const difference = bestRank && rank.findIndex((score, index) => score !== bestRank[index]);
                if (!bestRank || (difference >= 0 && rank[difference] > bestRank[difference])) {
                    bestRank = rank;
                    bestMove = move;
                }
            }
            return bestMove;
        }

        function evaluateBoard(board) {
            let p1Count = 0, p2Count = 0;
            for (let i = 0; i < 37; i++) {
                if (board[i] === 'P1') p1Count++;
                else if (board[i] === 'P2') p2Count++;
            }
            return p2Count - p1Count;
        }

        function minimax(board, depth, alpha, beta, isMax) {
            if (depth === 0) return evaluateBoard(board);
            if (isMax) {
                let maxEval = -Infinity;
                let moves = getAllPlayerMoves(board, 'P2');
                if (moves.length === 0) return -1000;
                for (let move of moves) {
                    let simBoard = [...board];
                    simBoard[move.targetNode] = 'P2';
                    simBoard[move.fromNode] = null;
                    if (move.capturedNode !== null) simBoard[move.capturedNode] = null;
                    let evalVal = minimax(simBoard, depth - 1, alpha, beta, false);
                    maxEval = Math.max(maxEval, evalVal);
                    alpha = Math.max(alpha, evalVal);
                    if (beta <= alpha) break;
                }
                return maxEval;
            } else {
                let minEval = Infinity;
                let moves = getAllPlayerMoves(board, 'P1');
                if (moves.length === 0) return 1000;
                for (let move of moves) {
                    let simBoard = [...board];
                    simBoard[move.targetNode] = 'P1';
                    simBoard[move.fromNode] = null;
                    if (move.capturedNode !== null) simBoard[move.capturedNode] = null;
                    let evalVal = minimax(simBoard, depth - 1, alpha, beta, true);
                    minEval = Math.min(minEval, evalVal);
                    beta = Math.min(beta, evalVal);
                    if (beta <= alpha) break;
                }
                return minEval;
            }
        }

        function handleInput(clientX, clientY) {
            if (gameState.gameOver || activeAnimation) return;
            if (config.mode === 'ai' && gameState.turn !== 'P1') return;
            if (config.mode === 'online' && (!onlineState.startedLocally || gameState.turn !== onlineState.role)) return;

            const rect = CANVAS.getBoundingClientRect();
            let x = clientX - rect.left;
            let y = clientY - rect.top;

            // v16: inverse of the P2 canvas transform, so taps select the correct node.
            if (config.mode === 'online' && onlineState.role === 'P2') {
                x = canvasWidth - x;
                y = canvasHeight - y;
            }

            // No ripple animation on taps: prioritize immediate touch response.

            let touchedIdx = null;
            let minDist = Infinity;

            computedNodes.forEach((node, idx) => {
                const d = Math.hypot(node.x - x, node.y - y);
                const hitRadius = Math.max(node.radius * 2.2, 24);
                if (d <= hitRadius && d < minDist) {
                    minDist = d;
                    touchedIdx = idx;
                }
            });

            if (touchedIdx === null) {
                render();
                return;
            }

            const touchedPiece = gameState.board[touchedIdx];

            if (gameState.multiCaptureActive) {
                const move = gameState.legalMoves.find(m => m.targetNode === touchedIdx);
                if (move) executeMove(gameState.selectedNode, move);
                return;
            }

            if (touchedPiece === gameState.turn) {
                gameState.selectedNode = touchedIdx;
                gameState.legalMoves = getLegalMovesForPiece(touchedIdx, gameState.board, gameState.turn, false);
                audio.playSelect();
                render();
                return;
            }

            if (gameState.selectedNode !== null) {
                const move = gameState.legalMoves.find(m => m.targetNode === touchedIdx);
                if (move) executeMove(gameState.selectedNode, move);
            }
        }

        function updateUI() {
            const lang = I18N[config.lang];

            document.getElementById('count-p1').innerText = gameState.p1Count;
            document.getElementById('count-p2').innerText = gameState.p2Count;

            document.getElementById('lost-p1').innerText = `(${config.lang === 'hi' ? 'कटी' : 'Captured'}: ${18 - gameState.p1Count})`;
            document.getElementById('lost-p2').innerText = `(${config.lang === 'hi' ? 'कटी' : 'Captured'}: ${18 - gameState.p2Count})`;

            const p1Label = document.getElementById('lbl-p1-name');
            const p2Label = document.getElementById('lbl-p2-name');

            if (config.mode === 'ai') {
                p1Label.innerText = config.username + ` (${lang.you})`;
                p2Label.innerText = lang.computer;
            } else if (config.mode === 'online') {
                p1Label.innerText = onlineState.role === 'P1' ? `${config.p1Name || config.username} (${lang.you})` : (config.p1Name || 'Player 1');
                p2Label.innerText = onlineState.role === 'P2' ? `${config.p2Name || config.username} (${lang.you})` : (config.p2Name || 'Player 2');
            } else {
                p1Label.innerText = config.username;
                p2Label.innerText = lang.p2Default;
            }

            const cardP1 = document.getElementById('card-p1');
            const cardP2 = document.getElementById('card-p2');
            const badgeP1 = document.getElementById('badge-p1');
            const badgeP2 = document.getElementById('badge-p2');

            cardP1.classList.remove('opacity-60');
            cardP2.classList.remove('opacity-60');
            if (gameState.turn === 'P1') {
                cardP2.classList.add('opacity-60');
                badgeP1.classList.remove('hidden');
                badgeP2.classList.add('hidden');
            } else {
                cardP1.classList.add('opacity-60');
                badgeP2.classList.remove('hidden');
                badgeP1.classList.add('hidden');
            }

            // Place actual player cards on opposite sides of the canvas.
            // Online role follows the local account; Pass & Play keeps P1 below and P2 above for the entire match.
            const myRole = config.mode === 'online' ? (onlineState.role || 'P1') :
                'P1';
            const opponentCard = myRole === 'P1' ? cardP2 : cardP1;
            const selfCard = myRole === 'P1' ? cardP1 : cardP2;
            const opponentSlot = document.getElementById('gotix-opponent-slot');
            const selfSlot = document.getElementById('gotix-self-slot');
            if (opponentSlot && opponentCard.parentElement !== opponentSlot) opponentSlot.appendChild(opponentCard);
            if (selfSlot && selfCard.parentElement !== selfSlot) selfSlot.appendChild(selfCard);
            opponentCard.classList.remove('gotix-my-card');
            selfCard.classList.add('gotix-my-card');
            updateTurnWarnings();
            updateCompactOnlineHud();
            const statusMsg = document.getElementById('status-message');
            if (gameState.gameOver) {
                statusMsg.innerText = lang.statusGameOver;
            } else if (config.mode === 'online') {
                const mins = String(Math.floor(onlineState.moveTimer / 60)).padStart(2, '0');
                const secs = String(onlineState.moveTimer % 60).padStart(2, '0');
                const timerText = ` ⏳ (${mins}:${secs})`;

                if (gameState.turn === onlineState.role) {
                    statusMsg.innerText = lang.yourTurnStatus + timerText;
                } else {
                    statusMsg.innerText = lang.opponentTurnStatus + timerText;
                }
            } else if (gameState.turn === 'P1') {
                statusMsg.innerText = config.mode === 'ai' ? lang.turnYou : lang.turnP1;
            } else {
                statusMsg.innerText = config.mode === 'ai' ? lang.turnComputer : lang.turnP2;
            }

            const btnFinish = document.getElementById('btn-finish-multi');
            if (gameState.multiCaptureActive) {
                btnFinish.classList.remove('hidden');
            } else {
                btnFinish.classList.add('hidden');
            }

            // Restart is local to Vs Computer; never reset an online match accidentally.
            const btnRestart = document.getElementById('btn-reset');
            btnRestart.classList.toggle('hidden', config.mode !== 'ai');

            const btnUndo = document.getElementById('btn-undo');
            btnUndo.disabled = (config.mode !== 'ai' || gameState.history.length === 0 || gameState.turn === 'P2');
        }

        // v19.1.1: translate legacy UI that predates data-i18n, without replacing icon nodes.
        const EXTRA_TRANSLATIONS = {
            'txt-menu-subtitle': ['18 गोटियाँ · एक रणनीतिक मुकाबला', '18 pieces · One strategic battle'],
            'txt-rules-title': ['18 गुटी — खेल के नियम', '18 Guti — Game Rules'],
            'onboard-tutorial-title': ['कैसे खेलें?', 'How to Play?'],
            'txt-diff-label': ['कठिनाई', 'Difficulty'],
            'lbl-lang-text': ['भाषा', 'Language']
        };
        const EXTRA_SELECTORS = [
            ['.royal-overline', 'पारंपरिक रणनीति खेल', 'THE TRADITIONAL STRATEGY GAME'],
            ['.royal-mode-copy small', 'दोस्तों को चुनौती दें · खिलाड़ी खोजें', 'Challenge Friends · Find Players'],
            ['#btn-start-ai small', 'अपनी रणनीति का अभ्यास करें', 'Practice your strategy'],
            ['#btn-start-pvp small', 'दो खिलाड़ी · एक फ़ोन', 'Two players · One phone'],
            ['.royal-footer-note', 'Mindo: 18 Goti ✦ सोचें · चलें · जीतें', 'Mindo: 18 Goti ✦ THINK · MOVE · WIN'],
            ['#onboard-language h3', 'अपनी भाषा चुनें', 'Choose Language'],
            ['#box-ai-speed > label', 'कंप्यूटर की चाल की गति', 'Computer Move Speed'],
            ['#box-ai-speed > p', 'केवल कंप्यूटर की चाल पर लागू।', 'Applies to computer moves only.'],
            ['#modal-settings .space-y-3 > div.font-bold', '♫ रॉयल साउंड पैक', '♫ Royal Sound Pack'],
            ['#modal-settings .space-y-3 > p', 'संगीत: ऊपर ♫ · ध्वनि: स्पीकर · अपने आप सुरक्षित', 'Music: top bar ♫ · Effects: speaker · Saved automatically'],
            ['#opt-mode-pvp', 'दो खिलाड़ी (एक फ़ोन)', '2 Players (Local)'],
            ['#opt-mode-ai', 'कंप्यूटर के साथ', 'Vs Computer AI']
        ];
        const EXTRA_OPTIONS = {
            'select-ai-speed': [['तेज़ — 300ms','सामान्य — 700ms (डिफ़ॉल्ट)','धीमा — 1200ms'],['Fast — 300ms','Normal — 700ms (Default)','Relaxed — 1200ms']],
            'select-ai-diff': [['आसान','मध्यम','कठिन'],['Easy','Medium','Hard']],
            'select-board-theme': [['लकड़ी','रॉयल नेवी और गोल्ड','क्लासिक हरा','गहरा स्लेट','आइवरी','वन'],['Wooden','Royal Navy & Gold','Classic Green','Dark Slate','Ivory Parchment','Forest Moss']],
            'select-piece-theme': [['लाल और नीला','सुनहरा और चाँदी','क्रिमसन और टील','एमराल्ड और इंडिगो'],['Red & Blue','Gold & Silver','Crimson & Teal','Emerald & Indigo']],
            'select-piece-style': [['खड़ी 3D गोटियाँ','ऊपर से गोलाकार 3D गोटियाँ'],['Vertical 3D Pieces','Top-Down 3D Spheres']]
        };
        function translateExtras() {
            const index = config.lang === 'hi' ? 0 : 1;
            for (const [id, texts] of Object.entries(EXTRA_TRANSLATIONS)) {
                const el = document.getElementById(id);
                if (el) el.textContent = texts[index];
            }
            for (const [selector, hi, en] of EXTRA_SELECTORS) {
                const el = document.querySelector(selector);
                if (!el) continue;
                // Keep Font Awesome icon elements intact in buttons/labels.
                if (el.querySelector('i')) {
                    let textNode = [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
                    if (textNode) textNode.textContent = ' ' + (index === 0 ? hi : en);
                } else el.textContent = index === 0 ? hi : en;
            }
            for (const [id, languages] of Object.entries(EXTRA_OPTIONS)) {
                const select = document.getElementById(id);
                if (select) [...select.options].forEach((option, i) => {
                    if (languages[index][i]) option.textContent = languages[index][i];
                });
            }
            document.querySelectorAll('[data-diff]').forEach(btn => {
                const words = index === 0 ? {easy:'आसान',medium:'मध्यम',hard:'कठिन'} : {easy:'Easy',medium:'Medium',hard:'Hard'};
                btn.textContent = words[btn.dataset.diff] || btn.textContent;
            });
            const titles = {
                'btn-home-help': ['सहायता केंद्र','Help Center'],
                'btn-home-settings': ['सेटिंग्स','Settings'],
                'btn-game-more': ['अन्य विकल्प','More Options'],
                'btn-rules': ['नियम','Rules'],
                'btn-log': ['चालों का रिकॉर्ड','Move Log'],
                'btn-exit-game': ['होम पर वापस जाएँ','Back to Home'],
                'btn-bgm': ['पृष्ठभूमि संगीत','Background Music'],
                'btn-sound': ['ध्वनि प्रभाव','Sound Effects']
            };
            for (const [id, labels] of Object.entries(titles)) {
                const el = document.getElementById(id);
                if (el) { el.title = labels[index]; if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', labels[index]); }
            }
        }

        function applyLanguage() {
            document.documentElement.lang = config.lang;
            const languageSelect = document.getElementById('select-game-language');
            if (languageSelect) languageSelect.value = config.lang;
            const lang = I18N[config.lang];
            document.querySelectorAll('[data-i18n]').forEach(el => {
                const key = el.getAttribute('data-i18n');
                if (!lang[key]) return;
                // Preserve icon markup: replacing innerText on an icon-bearing label removes its icon.
                if (el.querySelector('i')) {
                    const textNodes = [...el.childNodes].filter(n => n.nodeType === Node.TEXT_NODE);
                    if (textNodes.length) {
                        textNodes[0].textContent = ' ' + lang[key];
                        for (const node of textNodes.slice(1)) node.textContent = '';
                    } else {
                        let label = el.querySelector(':scope > .gotix-i18n-label');
                        if (!label) { label = document.createElement('span'); label.className = 'gotix-i18n-label'; el.appendChild(label); }
                        label.textContent = lang[key];
                    }
                } else el.textContent = lang[key];
            });

            document.getElementById('txt-app-title').innerText = config.lang === 'hi' ? "Mindo: 18 गोटी" : "Mindo: 18 Goti";
            document.getElementById('txt-btn-undo').innerText = lang.btnUndo;
            document.getElementById('txt-btn-finish').innerText = lang.btnFinish;
            document.getElementById('txt-btn-restart').innerText = lang.btnRestart;
            
            translateExtras();
            if (typeof renderHelpCenter === 'function' && !document.getElementById('modal-help-center').classList.contains('hidden')) renderHelpCenter();
            const placeholders = { 'input-username':['नाम दर्ज करें...','Enter nickname...'], 'input-room-code':['रूम कोड','ROOM CODE'] };
            for (const [id, labels] of Object.entries(placeholders)) { const el = document.getElementById(id); if (el) el.placeholder = labels[config.lang === 'hi' ? 0 : 1]; }
            updateUI();
            updateMoveLogUI();
            updateProfileModalUI();
            if (typeof showTutorialStep === "function" && !document.getElementById("onboard-tutorial")?.classList.contains("hidden")) showTutorialStep();
        }

        window.addEventListener('resize', resizeCanvas);
        if (window.ResizeObserver) {
            const boardObserver = new ResizeObserver(() => {
                if (CANVAS && CTX) resizeCanvas();
            });
            boardObserver.observe(document.getElementById('board-box'));
        }
        
        function initCanvasListeners() {
            if (!CANVAS) return;
            CANVAS.addEventListener('pointerdown', e => {
                e.preventDefault();
                handleInput(e.clientX, e.clientY);
            }, { passive: false });
        }

        document.getElementById('btn-finish-multi').addEventListener('click', () => {
            if (!gameState.multiCaptureActive || gameState.gameOver) return;
            audio.playSelect();
            endTurn();
        });

        document.getElementById('btn-reset').addEventListener('click', () => {
            if (config.mode !== 'ai') return;
            audio.playSelect();
            const promptText = config.lang === 'hi'
                ? 'Computer के साथ नया गेम शुरू करें? वर्तमान गेम की प्रगति मिट जाएगी।'
                : 'Restart the game against Computer? Current game progress will be lost.';
            if (!window.confirm(promptText)) return;
            clearOfflineSave();
            initGame(true);
        });

        document.getElementById('btn-play-again').addEventListener('click', () => {
            audio.playSelect();
            document.getElementById('modal-win').classList.add('hidden');
            clearOfflineSave();
            startWithWelcome();
        });

        document.getElementById('btn-win-home').addEventListener('click', async () => {
            if (config.mode === 'online') await leaveOnlineRoom(false);
            else clearOfflineSave();
            audio.playSelect();
            document.getElementById('modal-win').classList.add('hidden');
            document.getElementById('modal-start-menu').classList.remove('hidden');
        });

        // v19.2.6: help is independent of match navigation and Firebase.
        const helpCenter = document.getElementById('modal-help-center');
        const helpContent = document.getElementById('gotix-help-content');
        let activeHelpTab = 'how';
        function renderHelpCenter() {
            const hi = config.lang === 'hi';
            const tabs = {
                how: hi ? 'कैसे खेलें' : 'How to Play',
                game: hi ? 'खेल परिचय' : 'About Game',
                developer: hi ? 'डेवलपर' : 'Developer'
            };
            document.getElementById('gotix-help-title').textContent = hi ? 'सहायता केंद्र' : 'Help Center';
            document.querySelectorAll('[data-help-tab]').forEach(button => {
                const selected = button.dataset.helpTab === activeHelpTab;
                button.textContent = tabs[button.dataset.helpTab];
                button.classList.toggle('active', selected);
                button.setAttribute('aria-selected', String(selected));
            });
            if (activeHelpTab === 'how') {
                // Reuse the game's existing, translated rules as the single source of truth.
                helpContent.innerHTML = I18N[config.lang].rulesText;
            } else if (activeHelpTab === 'game') {
                helpContent.innerHTML = hi
                    ? '<h3>Mindo: 18 Goti — भारतीय रणनीतिक बोर्ड गेम</h3><p>Mindo: 18 Goti पारंपरिक 18 गोटी के खेल से प्रेरित दो खिलाड़ियों का रणनीतिक खेल है। प्रत्येक खिलाड़ी के पास 18 गोटियाँ होती हैं। सही चाल, प्रतिद्वंद्वी की गोटियाँ काटना और आगे की योजना बनाना जीत की कुंजी है।</p><p>खेल के उपलब्ध मोड: Pass & Play और Vs Computer।</p>'
                    : '<h3>Mindo: 18 Goti — Indian Strategy Board Game</h3><p>Mindo: 18 Goti is a two-player strategy game inspired by the traditional Indian 18 Guti game. Each player begins with 18 pieces. Plan your moves, capture opposing pieces, and outmaneuver your opponent.</p><p>Available modes: Pass & Play and Vs Computer.</p>';
            } else {
                helpContent.innerHTML = hi
                    ? '<h3>Mindo: 18 Goti टीम</h3><p><b>विकसित किया:</b> Abhinav Shukla</p><p><b>सहयोगी:</b> Arush Shukla और Anuj Shukla</p>'
                    : '<h3>Mindo: 18 Goti Team</h3><p><b>Developed by:</b> Abhinav Shukla</p><p><b>Contributors:</b> Arush Shukla and Anuj Shukla</p>';
            }
        }
        document.getElementById('btn-home-help').addEventListener('click', () => {
            audio.playSelect(); activeHelpTab = 'how'; renderHelpCenter();
            helpCenter.classList.remove('hidden'); helpCenter.classList.add('flex');
        });
        document.getElementById('btn-close-help-center').addEventListener('click', () => {
            helpCenter.classList.add('hidden'); helpCenter.classList.remove('flex');
        });
        helpCenter.addEventListener('click', event => {
            if (event.target === helpCenter) document.getElementById('btn-close-help-center').click();
        });
        document.querySelectorAll('[data-help-tab]').forEach(button => button.addEventListener('click', () => {
            audio.playSelect(); activeHelpTab = button.dataset.helpTab; renderHelpCenter();
        }));
        // Android hardware back closes Help first; home screen uses native navigation.
        if (window.Capacitor?.Plugins?.App?.addListener) {
            window.Capacitor.Plugins.App.addListener('backButton', () => {
                if (!helpCenter.classList.contains('hidden')) document.getElementById('btn-close-help-center').click();
                else if (document.getElementById('modal-start-menu').classList.contains('hidden'))
                    document.getElementById('btn-exit-game').click();
            });
        }

        document.getElementById('btn-exit-game').addEventListener('click', async () => {
            audio.playSelect();
            const activeMatch = !gameState.gameOver &&
                (config.mode !== 'online' || onlineState.startedLocally);
            const warning = activeMatch
                ? (config.mode === 'online' ? 'Leaving this online match will count as a loss. Exit?' : 'Save this offline match and return to the menu?')
                : 'क्या आप गेम से बाहर निकलना चाहते हैं? / Exit game?';
            if (!window.confirm(warning)) return;
            if (activeMatch) {
                saveOfflineMatch();
                stopTimer();
            }
            if (aiActionTimer !== null) { clearTimeout(aiActionTimer); aiActionTimer = null; }
            activeAnimation = null;
            document.getElementById('modal-start-menu').classList.remove('hidden');
        });

        document.getElementById('btn-undo').addEventListener('click', () => {
            if (config.mode === 'ai' && !gameState.gameOver && gameState.history.length > 0) {
                audio.playSelect();
                if (aiActionTimer !== null) { clearTimeout(aiActionTimer); aiActionTimer = null; }
                const last = gameState.history.pop();
                gameState.board = last.board;
                gameState.turn = last.turn;
                if (Number.isInteger(last.positionCount)) positionHistory.length = Math.min(last.positionCount, positionHistory.length);
                else { positionHistory = []; recordTurnPosition(); }
                gameState.p1Count = last.p1Count;
                gameState.p2Count = last.p2Count;
                gameState.moveLogs = last.moveLogs || [];
                gameState.elapsedSeconds = last.elapsedSeconds || 0;
                gameState.gameOver = false;
                gameState.multiCaptureActive = false;
                gameState.selectedNode = null;
                gameState.legalMoves = [];
                if (activeAnimation) activeAnimation = null;
                document.getElementById('modal-win').classList.add('hidden');
                updateMoveLogUI();
                updateUI();
                render();
                saveOfflineMatch();
            }
        });

        const startMenuModal = document.getElementById('modal-start-menu');
        const profileModal = document.getElementById('modal-profile');
        const settingsModal = document.getElementById('modal-settings');
        const rulesModal = document.getElementById('modal-rules');
        const logModal = document.getElementById('modal-log');

        document.querySelectorAll('.btn-diff-choice').forEach(btn => {
            btn.addEventListener('click', (e) => {
                audio.playSelect();
                config.aiDiff = e.currentTarget.getAttribute('data-diff');
                document.getElementById('select-ai-diff').value = config.aiDiff;
                localStorage.setItem('gotix_ai_difficulty', config.aiDiff);
                refreshDifficultySelection();
            });
        });

        const difficultyModal = document.getElementById('modal-difficulty');
        const savedDifficulty = localStorage.getItem('gotix_ai_difficulty');
        if (['easy', 'medium', 'hard'].includes(savedDifficulty)) {
            config.aiDiff = savedDifficulty;
            document.getElementById('select-ai-diff').value = savedDifficulty;
        }
        function refreshDifficultySelection() {
            document.querySelectorAll('.btn-diff-choice').forEach(btn => {
                const selected = btn.dataset.diff === config.aiDiff;
                btn.classList.toggle('gotix-diff-selected', selected);
                btn.setAttribute('aria-pressed', String(selected));
            });
        }
        function updateDifficultyLanguage() {
            const hindi = config.lang === 'hi';
            document.getElementById('difficulty-title').textContent = hindi ? 'कठिनाई चुनें' : 'Select Difficulty';
            document.getElementById('difficulty-description').textContent = hindi ? 'कंप्यूटर का स्तर चुनें' : 'Choose your computer opponent';
            document.getElementById('btn-difficulty-cancel').textContent = hindi ? 'रद्द करें' : 'Cancel';
            document.getElementById('btn-difficulty-start').textContent = hindi ? 'खेल शुरू करें' : 'Start Game';
            const labels = hindi ? {easy:'आसान', medium:'मध्यम', hard:'कठिन'} : {easy:'Easy', medium:'Medium', hard:'Hard'};
            document.querySelectorAll('[data-difficulty-label]').forEach(el => el.textContent = labels[el.dataset.difficultyLabel]);
        }
        document.getElementById('btn-start-ai').addEventListener('click', () => {
            audio.playSelect();
            updateDifficultyLanguage();
            refreshDifficultySelection();
            difficultyModal.classList.remove('hidden');
            difficultyModal.classList.add('flex');
        });
        document.getElementById('btn-difficulty-cancel').addEventListener('click', () => {
            difficultyModal.classList.add('hidden');
            difficultyModal.classList.remove('flex');
        });
        document.getElementById('btn-difficulty-start').addEventListener('click', () => {
            audio.playSelect();
            difficultyModal.classList.add('hidden');
            difficultyModal.classList.remove('flex');
            if (!confirmReplaceOfflineMatch()) return;
            clearOfflineSave();
            config.mode = 'ai';
            audio.playGameStart();
            btnAi.click();
            startMenuModal.classList.add('hidden');
            startWithWelcome();
        });

        document.getElementById('btn-start-pvp').addEventListener('click', () => {
            audio.playSelect();
            if (!confirmReplaceOfflineMatch()) return;
            clearOfflineSave();
            config.mode = 'pvp';
            audio.playGameStart();
            btnPvp.click();
            startMenuModal.classList.add('hidden');
            startWithWelcome();
        });

        document.getElementById('btn-user-profile').addEventListener('click', () => {
            audio.playSelect();
            updateProfileModalUI();
            profileModal.classList.remove('hidden');
        });

        document.getElementById('btn-menu-profile').addEventListener('click', () => {
            audio.playSelect();
            updateProfileModalUI();
            profileModal.classList.remove('hidden');
        });

        document.getElementById('btn-close-profile').addEventListener('click', () => profileModal.classList.add('hidden'));

        document.getElementById('btn-save-profile').addEventListener('click', () => {
            const nameInput = document.getElementById('input-username').value.trim();
            if (nameInput) {
                config.username = nameInput;
                localStorage.setItem('gutika_username', config.username);
                updateProfileModalUI();
            }
            profileModal.classList.add('hidden');
        });

        const moreButton = document.getElementById('btn-game-more');
        const moreMenu = document.getElementById('gotix-more-options');
        if (moreButton && moreMenu) {
            moreButton.addEventListener('click', () => {
                const opening = moreMenu.classList.contains('hidden');
                moreMenu.classList.toggle('hidden', !opening);
                moreButton.setAttribute('aria-expanded', String(opening));
            });
            moreMenu.addEventListener('click', (event) => {
                if (event.target.closest('button')) {
                    moreMenu.classList.add('hidden');
                    moreButton.setAttribute('aria-expanded', 'false');
                }
            });
        }
        document.getElementById('btn-settings').addEventListener('click', () => { audio.playSelect(); settingsModal.classList.remove('hidden'); });
        document.getElementById('btn-home-settings').addEventListener('click', () => { audio.playSelect(); settingsModal.classList.remove('hidden'); });
        document.getElementById('btn-close-settings').addEventListener('click', () => settingsModal.classList.add('hidden'));

        document.getElementById('btn-rules').addEventListener('click', () => {
            audio.playSelect();
            document.getElementById('txt-rules-content').innerHTML = I18N[config.lang].rulesText;
            rulesModal.classList.remove('hidden');
        });
        document.getElementById('btn-close-rules').addEventListener('click', () => rulesModal.classList.add('hidden'));
        document.getElementById('btn-understand').addEventListener('click', () => rulesModal.classList.add('hidden'));

        document.getElementById('btn-log').addEventListener('click', () => { audio.playSelect(); logModal.classList.remove('hidden'); });
        document.getElementById('btn-close-log').addEventListener('click', () => logModal.classList.add('hidden'));

        document.getElementById('btn-sound').addEventListener('click', () => {
            config.soundEnabled = !config.soundEnabled;
            localStorage.setItem('gotix_sound_enabled', String(config.soundEnabled));
            const btn = document.getElementById('btn-sound');
            btn.innerHTML = config.soundEnabled ? `<i class="fa-solid fa-volume-high text-xs"></i>` : `<i class="fa-solid fa-volume-xmark text-xs"></i>`;
        });

        document.getElementById('btn-bgm').addEventListener('click', () => { audio.playButtonClick(); audio.toggleBGM(); });

        document.getElementById('btn-toggle-piece-style').addEventListener('click', () => {
            audio.playSelect();
            config.pieceStyle = config.pieceStyle === 'vertical' ? 'sphere' : 'vertical';
            document.getElementById('select-piece-style').value = config.pieceStyle;
            render();
        });

        const btnPvp = document.getElementById('opt-mode-pvp');
        const btnAi = document.getElementById('opt-mode-ai');
        const boxAiDiff = document.getElementById('box-ai-diff');

        btnPvp.addEventListener('click', () => {
            config.mode = 'pvp';
            btnPvp.className = "py-2 px-3 rounded-xl border border-amber-600 bg-amber-600 text-white font-semibold text-center transition";
            btnAi.className = "py-2 px-3 rounded-xl border border-slate-300 bg-slate-100 text-slate-700 font-semibold text-center hover:bg-slate-200 transition";
            boxAiDiff.classList.add('hidden');
        });

        btnAi.addEventListener('click', () => {
            config.mode = 'ai';
            btnAi.className = "py-2 px-3 rounded-xl border border-amber-600 bg-amber-600 text-white font-semibold text-center transition";
            btnPvp.className = "py-2 px-3 rounded-xl border border-slate-300 bg-slate-100 text-slate-700 font-semibold text-center hover:bg-slate-200 transition";
            boxAiDiff.classList.remove('hidden');
        });

        document.getElementById('select-ai-speed').value = String(config.aiSpeed);
        document.getElementById('btn-save-settings').addEventListener('click', () => {
            config.aiDiff = document.getElementById('select-ai-diff').value;
            config.aiSpeed = Number(document.getElementById('select-ai-speed').value);
            localStorage.setItem('gotix_ai_speed', String(config.aiSpeed));
            config.boardTheme = document.getElementById('select-board-theme').value;
            resizeCanvas();
            const requestedPieceTheme = document.getElementById('select-piece-theme').value;
            config.pieceTheme = THEMES.pieces[requestedPieceTheme] ? requestedPieceTheme : 'red_black';
            config.pieceStyle = document.getElementById('select-piece-style').value;
            settingsModal.classList.add('hidden');
            render();
            updateUI();
        });

        // First-launch flow; completion stored only after account or guest choice.
        const onboarding = document.getElementById('onboarding');

        const tutorialSteps = {
          hi: [
            'प्रत्येक खिलाड़ी अपनी गोटियाँ बारी-बारी चलाता है। पहले अपनी गोटी चुनें, फिर बोर्ड पर उपलब्ध स्थान चुनें।',
            'गोटी बोर्ड की बनी हुई रेखाओं के अनुसार ही चल सकती है। चाल के लिए दिखाई देने वाले वैध स्थान चुनें।',
            'नियमों के अनुसार प्रतिद्वंद्वी की गोटी काटें। जहाँ लगातार काटना संभव हो, अपनी बारी पूरी करने के निर्देश देखें।',
            'प्रतिद्वंद्वी की सभी गोटियाँ समाप्त करने या खेल के निर्धारित जीत नियम पूरे करने पर जीत होती है। पूरी नियमावली ? बटन में उपलब्ध है।'
          ],
          en: [
            'Players take turns. Tap one of your pieces, then tap a valid destination on the board.',
            'Pieces move along the lines drawn on the board. Select only legal destinations.',
            'Capture opponent pieces according to the game rules. Follow the prompts for consecutive captures.',
            'Win by meeting the game victory conditions. You can reopen the full rules with the ? button.'
          ]
        };
        let tutorialIndex = 0;
        function showTutorialStep() {
            const steps = tutorialSteps[config.lang] || tutorialSteps.hi;
            document.getElementById('onboard-tutorial-progress').textContent = `${tutorialIndex + 1} / ${steps.length}`;
            document.getElementById('onboard-tutorial-content').textContent = steps[tutorialIndex];
            document.getElementById('onboard-tutorial-next').textContent = tutorialIndex === steps.length-1 ? (config.lang === 'hi' ? 'खेल शुरू करें' : 'Start Playing') : (config.lang === 'hi' ? 'अगला' : 'Next');
        }
        document.getElementById('onboard-tutorial-next').addEventListener('click',()=>{
            if (++tutorialIndex >= tutorialSteps[config.lang].length) finishOnboarding();
            else showTutorialStep();
        });
        function finishOnboarding() { localStorage.setItem('gutika_onboarding_v2','complete'); onboarding.classList.add('hidden'); startMenuModal.classList.remove('hidden'); updateProfileModalUI(); }
        window.onload = () => {
            CANVAS = document.getElementById('gameCanvas');
            if (CANVAS) {
                CTX = CANVAS.getContext('2d');
                initCanvasListeners();
            }
            config.lang = window.MindoLanguage.get();
            applyLanguage();
            resizeCanvas();
            initGame(true);
            const resumeRequested = new URLSearchParams(location.search).get('resume') === '1';
            const resumed = resumeRequested && restoreOfflineMatch();
            if (!resumed && localStorage.getItem('gutika_onboarding_v2') !== 'complete') {
                startMenuModal.classList.add('hidden'); onboarding.classList.remove('hidden');
                document.getElementById('onboard-tutorial').classList.remove('hidden');
                showTutorialStep();
            }
        };

        // Menu-only soundtrack: existing screen navigation remains untouched.
        document.addEventListener('pointerdown', () => audio.unlock(), { once: true, capture: true });
        document.addEventListener('keydown', () => audio.unlock(), { once: true, capture: true });
        document.addEventListener('visibilitychange', () => audio.updateMusic());
        const gotixMenu = document.getElementById('modal-start-menu');
        if (gotixMenu) new MutationObserver(() => audio.updateMusic()).observe(gotixMenu, { attributes: true, attributeFilter: ['class'] });
        const gotixMusicSlider = document.getElementById('gotix-music-volume');
        const gotixSfxSlider = document.getElementById('gotix-sfx-volume');
        if (gotixMusicSlider) {
            gotixMusicSlider.value = Math.round(config.musicVolume * 100);
            gotixMusicSlider.addEventListener('input', e => {
                config.musicVolume = Number(e.target.value) / 100;
                localStorage.setItem('gotix_music_volume', String(config.musicVolume));
                audio.updateMusic();
            });
        }
        if (gotixSfxSlider) {
            gotixSfxSlider.value = Math.round(config.sfxVolume * 100);
            gotixSfxSlider.addEventListener('input', e => {
                config.sfxVolume = Number(e.target.value) / 100;
                localStorage.setItem('gotix_sfx_volume', String(config.sfxVolume));
            });
        }
        audio.updateMusic();
