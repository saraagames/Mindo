/* GOTIX local shared player profile. No Firebase writes or invented rewards. */
(function(global){'use strict';
 const KEY='gotix.shared.profile.v1';
 const rewardGames=['gotix18','ludo'];
 const trackedGames=[...rewardGames,'chess','snakes-ladders','mens-morris','bagh-bakri','chauka-bara'];
 const emptyStats=()=>({played:0,wins:0,losses:0,draws:0,abandoned:0});
 function read(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch{return null}}
 function initial(){return {schema:1,id:'local-'+(global.crypto?.randomUUID?.()||String(Date.now())+'-'+Math.random().toString(36).slice(2)),name:'Guest Player',coins:0,xp:0,games:Object.fromEntries(trackedGames.map(game=>[game,emptyStats()]))}}
 function get(){let p=read();if(!p||p.schema!==1||!p.id){p=initial();save(p)}return p}
 function save(p){localStorage.setItem(KEY,JSON.stringify(p));global.dispatchEvent(new CustomEvent('gotix:profile-changed',{detail:p}));return p}
 function rename(name){if(typeof name!=='string'||!name.trim())return get();let p=get();p.name=name.trim().slice(0,24);return save(p)}
 function record(game,result,eventId){if(!trackedGames.includes(game)||!['win','loss','draw','abandoned'].includes(result))return false;const p=get();if(eventId){const seenKey='gotix.shared.event.'+game+'.'+eventId;if(localStorage.getItem(seenKey))return false;localStorage.setItem(seenKey,'1')}p.games??={};const s=p.games[game]??=emptyStats();s.played++;s[result==='win'?'wins':result==='loss'?'losses':result==='draw'?'draws':'abandoned']++;if(rewardGames.includes(game)){if(result==='win'){p.coins+=25;p.xp+=20}else if(result==='loss'){p.xp+=5}else if(result==='draw'){p.xp+=10}}save(p);return true}
 global.GOTIXProfile={get,rename,record};
})(window);
