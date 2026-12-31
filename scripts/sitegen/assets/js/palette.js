/* ═══════════════════════════════════════════════════════════════════════════
   全局基础设施：⌘K 检索面板 / 想听清单 / 播放队列
   ───────────────────────────────────────────────────────────────────────────
   三件事共用一份「派生索引」，全部惰性构建 + 模块级缓存：

     · 1172 首歌、662 位原唱、92 位观众、904 个演出日 —— 建一次几毫秒，
       但每次按键都重建就会白烧 CPU，所以只建一次；
     · 检索**只重画结果区**，输入框节点永远不重建 —— 重建会打断 IME、
       把光标弹到末尾（v3.7.20 踩过这个坑）；
     · 想听清单存 localStorage，变更时派发 `sui:wishlist` 事件并就地刷新
       全站 `[data-wish]` 按钮的 aria-pressed，不需要谁去轮询；
     · document 级监听一律只绑一次，事件里现找节点（无状态、零泄漏）。

   想听按钮全站通用：任何地方只要渲染
   `<button data-wish="歌名" aria-pressed="false">♡</button>`，
   文档级的委托就会接管它 —— 不用每个视图各写一套绑定。
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var C = window.SUICore, D = window.SUIDomain;
  var esc = C.esc;

  /* ═══════ 想听清单 ═══════ */
  var WISH_KEY = 'sui-wishlist';
  var wishSet = null;
  let wishRaw, undoNotice;

  // Commit before painting. Never overwrite an unseen edit from another tab.
  function commitWish(names) {
    try {
      if (wishRaw === undefined) {
        C.toast('无法读取原清单，已停止写入');
        return false;
      }
      if (localStorage.getItem(WISH_KEY) !== wishRaw) {
        wishSet = null;
        syncWishUi();
        C.toast('清单已在其他页面更新，请再试一次');
        return false;
      }
      if (names.length) localStorage.setItem(WISH_KEY, JSON.stringify(names));
      else localStorage.removeItem(WISH_KEY);
    } catch (_) {
      C.toast('未能保存，清单未更改。请检查浏览器存储空间');
      return false;
    }
    wishSet = null;
    syncWishUi();
    return true;
  }

  function offerUndo(names, message, position = 0) {
    undoNotice?.remove();
    const notice = C.h('<div class="toast wish-undo"><span>' + esc(message) +
      '</span><button type="button">撤销</button></div>');
    undoNotice = notice;
    const button = notice.querySelector('button');
    button.onclick = () => {
      const merged = Object.keys(wish());
      merged.splice(position, 0, ...names.filter(n => !wish()[n]));
      if (commitWish(merged)) {
        notice.remove();
        C.toast('已恢复到想听清单');
      }
    };
    document.getElementById('toastRoot').append(notice);
    let timer;
    const pause = () => clearTimeout(timer);
    const start = () => {
      pause();
      if (!notice.matches(':focus-within,:hover')) timer = setTimeout(() => notice.remove(), 8000);
    };
    notice.onmouseenter = pause;
    notice.onmouseleave = start;
    notice.addEventListener('focusin',pause);
    notice.addEventListener('focusout',() => queueMicrotask(start));
    start();
  }

  function wish() {
    if (wishSet) return wishSet;
    wishSet = Object.create(null);
    try {
      wishRaw = undefined;
      var raw = localStorage.getItem(WISH_KEY);
      var arr = raw === null ? [] : JSON.parse(raw);
      if (Array.isArray(arr) && arr.every(n => typeof n === 'string' && n)) wishRaw = raw;
      if (Object.prototype.toString.call(arr) === '[object Array]') {
        arr.forEach(function (n) { if (typeof n === 'string' && n) wishSet[D.findSong(n)?.name || n] = 1; });
      }
    } catch (e) { /* 隐私模式 / JSON 损坏 → 退回空清单，绝不能因此白屏 */ }
    return wishSet;
  }

  function syncWishUi() {
    var set = wish();
    var all = document.querySelectorAll('[data-wish]');
    for (var i = 0; i < all.length; i++) {
      var b = all[i];
      var name = b.getAttribute('data-wish');
      var on = !!set[name];
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.setAttribute('aria-label', (on ? '从想听清单移除 ' : '加入想听清单 ') + name);
      b.textContent = on ? '♥' : '♡';
    }
    var n = Object.keys(set).length;
    var badge = document.getElementById('meBadge');
    if (badge) { badge.textContent = n ? String(n) : ''; badge.hidden = !n; }
    document.dispatchEvent(new CustomEvent('sui:wishlist', { detail: { count: n } }));
  }

  var Me = {
    has: function (n) { return !!wish()[n]; },
    count: function () { return Object.keys(wish()).length; },
    /* 只返回还在曲库里的歌（数据更新后被删掉的条目自动消失，不会留死链） */
    list: function () {
      return Object.keys(wish()).map(function (n) { return D.findSong(n); }).filter(Boolean);
    },
    toggle: function (n) {
      if (!n) return false;
      const names = Object.keys(wish());
      const adding = !wish()[n];
      if (!commitWish(adding ? [...names, n] : names.filter(x => x !== n))) return !adding;
      if (adding) C.toast('已加入想听清单 ♥');
      else offerUndo([n], '已移除《' + n + '》', names.indexOf(n));
      return adding;
    },
    clear: function () {
      const names = Object.keys(wish());
      if (names.length && commitWish([])) offerUndo(names, '已清空 ' + names.length + ' 首想听歌曲');
    }
  };
  window.SUIMe = Me;

  // Only store catalog references, never playback URLs or user-supplied markup.
  const LOG_KEY = 'sui-listening-v1';
  function resolveTrack(item) {
    if (typeof item?.name !== 'string' || typeof item.bv !== 'string') return null;
    const song = D.reference(item.name,item.sid).song;
    const clip = song?.bili?.find(c => c.bv === item.bv);
    if (!clip || clip.check?.state === 'gone') return null;
    const track = { name: song.name, sid:song.sid, bv: clip.bv, fixed: item.fixed === true };
    if (item.reviewYear && item.reviewYear === clip.live?.slice(0, 4)) {
      track.reviewYear = item.reviewYear;
    }
    return track;
  }
  // Backups may overlap. Keep the larger count per song/year on repeated imports.
  function mergeYears(...sources) {
    const years = {};
    for (const source of sources) {
      for (const [year, songs] of Object.entries(source || {})) {
        if (!/^20[0-9]{2}$/.test(year) || !songs) continue;
        for (const [name, count] of Object.entries(songs)) {
          if (!Number.isSafeInteger(count) || count <= 0 || D.findSong(name)?.name !== name) continue;
          const bucket = years[year] ||= Object.create(null);
          bucket[name] = Math.max(bucket[name] || 0, count);
        }
      }
    }
    return years;
  }
  function mergeTapes(...sources) {
    const tapes = new Map();
    for (const list of sources) {
      if (list == null) continue;
      if (!Array.isArray(list)) throw Error('磁带格式无效');
      for (const tape of list) {
        if (typeof tape?.name !== 'string' || !tape.name.trim() ||
            !Array.isArray(tape.tracks) || tape.tracks.length > 5000) throw Error('磁带格式无效');
        const tracks = tape.tracks.map(resolveTrack).filter(Boolean);
        if (!tracks.length) continue;
        const name = tape.name.trim().slice(0,60);
        const key = JSON.stringify([name, tracks.map(t => [t.name,t.bv])]);
        tapes.set(key, {name, tracks});
      }
    }
    return [...tapes.values()];
  }
  function normalizeLog(log) {
    const history = new Map();
    for (const item of log.history) {
      const track = resolveTrack(item);
      if (track && !history.has(track.sid + '/' + track.bv)) history.set(track.sid + '/' + track.bv, track);
      if (history.size >= 30) break;
    }
    if (!Array.isArray(log.tracks) || log.tracks.length > 5000) throw Error('无效的播放队列');
    const tracks = log.tracks.map(resolveTrack);
    const current = tracks[log.index];
    const valid = tracks.filter(Boolean);
    return { pending:log.pending || [], tapes:mergeTapes(log.tapes), years:mergeYears(log.years), history: [...history.values()], tracks: valid, index: Math.max(0, valid.indexOf(current)) };
  }
  let log = { tapes: [], history: [], tracks: [], index: 0, years: {} };
  let logSnapshot;
  function refreshLog() {
    const saved = localStorage.getItem(LOG_KEY);
    if (saved === logSnapshot) return;
    const previous = saved ? JSON.parse(saved) : {tracks:[],history:[],index:0};
    const next = normalizeLog(inspect({wishlist:[],...previous}).clean);
    next.tapes = log.tapes;
    next.pending = uniquePending(log.pending,next.pending);
    log = next;
    logSnapshot = saved;
  }
  try { refreshLog(); } catch (_) { /* 存储不可用时仍可在当前会话中使用。 */ }
  // Playback is frequent and tab-local. Never overwrite another tab's tape edits.
  const TAPE_KEY = 'sui-tapes-v1';
  let tapeSnapshot = null;
  function refreshTapes() {
    const raw = localStorage.getItem(TAPE_KEY);
    if (raw === tapeSnapshot) return false;
    const {clean} = inspect({wishlist:[],tracks:[],history:[],tapes:JSON.parse(raw || '[]')});
    log.tapes = mergeTapes(clean.tapes);
    log.pending = uniquePending(log.pending,clean.pending);
    tapeSnapshot = raw;
    document.dispatchEvent(new Event('sui:tapes'));
    return true;
  }
  try { refreshTapes(); } catch (_) {}
  window.addEventListener('storage', e => {
    if (!e.key || e.key === TAPE_KEY) refreshTapes();
    if (!e.key || e.key === WISH_KEY) { undoNotice?.remove(); wishSet = null; syncWishUi(); }
  });
  function checkTapes(tapes) {
    if (refreshTapes()) throw Error('磁带已在其他标签页更改，请重试');
    const data = JSON.stringify(tapes);
    if (data.length > (tapeSnapshot?.length || 0) && new Blob([data]).size > 1200000)
      throw Error('磁带过多，请先导出备份并整理磁带');
    return data;
  }
  const playbackJSON = data => JSON.stringify({...data, tapes:undefined});
  function changed() { document.dispatchEvent(new CustomEvent('sui:listening')); }
  Me.log = () => log;
  Me.listen = (song, clip) => {
    try { refreshLog(); } catch (_) {}
    const track = { name: song.name, sid:song.sid, bv: clip.bv };
    const year = new Date().getFullYear();
    const counts = log.years[year] ||= Object.create(null);
    counts[song.name] = (counts[song.name] || 0) + 1;
    log.history = [track, ...log.history.filter(r => r.name !== song.name || r.bv !== clip.bv)].slice(0, 30);
    savePlayback(clip);
    if (queue.items.length && !drawer.inert) paintQueue();
  };
  function savePlayback(clip) {
    if (queue.items.length) {
      // A catalog song can occur repeatedly with different recordings.
      // Keep each selection on its own queue entry, never on the catalog object.
      queue.items[queue.idx] = { ...queue.items[queue.idx], selectedTake:clip };
      log.index = queue.idx;
      log.tracks = queue.items.map(s => ({
        name: s.name, sid:s.sid, bv: (D.defaultTake(s) || s.bili[0]).bv,
        // Older readers restore just the chosen BV instead of all years.
        fixed: s.bili.length === 1 || !!s.reviewYear,
        reviewYear: s.reviewYear
      }));
    }
    try {
      if (localStorage.getItem(LOG_KEY) !== logSnapshot) throw Error('档案已变动');
      const encoded = playbackJSON(log);
      localStorage.setItem(LOG_KEY,encoded);
      logSnapshot = encoded;
    } catch (_) { C.toast('续听记录未写入，请检查空间或刷新档案'); }
    changed();
  }
  Me.clearListening = () => {
    try { refreshLog(); } catch (_) { C.toast('无法读取本地记录'); return; }
    const next = { pending:log.pending, history: [], tracks: [], index: 0, years: {}, tapes:log.tapes };
    try {
      const encoded = next.pending?.length ? playbackJSON(next) : null;
      if (encoded) localStorage.setItem(LOG_KEY,encoded);
      else localStorage.removeItem(LOG_KEY);
      logSnapshot = encoded;
    } catch (_) { C.toast('无法清除本地记录'); return; }
    log = next;
    changed();
  };
  Me.saveTapes = tapes => {
    const data = checkTapes(tapes);
    localStorage.setItem(TAPE_KEY, data);
    tapeSnapshot = data;
    log.tapes = tapes;
    document.dispatchEvent(new Event('sui:tapes'));
  };
  Me.resume = () => {
    const items = log.tracks.map(t => {
      const s = D.findSong(t.name);
      const selectedTake = s.bili.find(c => c.bv === t.bv);
      if (t.reviewYear) {
        return { ...s, selectedTake, reviewYear:t.reviewYear, bili:D.clipsInYear(s, t.reviewYear) };
      }
      return { ...s, selectedTake, bili:t.fixed ? [selectedTake] : s.bili };
    });
    if (items.length) window.SUIQueue.set(items, log.index, log.tracks[log.index].bv);
  };
  function uniquePending(...lists) {
    return [...new Map(lists.flatMap(list => (list || []).map(r=>[JSON.stringify(r),r]))).values()];
  }

  // Preserve the location of a broken reference, including its original tape position.
  function inspect(data) {
    const pending = [], years = Object.create(null);
    let matched = 0;
    function resolve(item, source, position, extra={}) {
      const {name,bv,sid} = item || {};
      if (typeof name !== 'string' || !name || (sid != null && typeof sid !== 'string'))
        throw Error('档案中的曲目格式无效');
      const ref = D.reference(name,sid);
      const clip = ref.song?.bili?.find(c=>c.bv===bv);
      const reason = !ref.song ? ref.reason : source==='想听' || source==='年度' ? '' :
        !clip ? '录播失联' : clip.check?.state==='gone' ? '已下架' : '';
      if (reason) {
        pending.push({source,position,name,sid,bv,reason,
          fixed:item.fixed,reviewYear:item.reviewYear,...extra});
        return null;
      }
      matched++;
      return ref.song;
    }
    function tracks(list,source,extra) {
      if (!Array.isArray(list) || list.length>5000) throw Error('曲目清单格式无效或过长');
      return list.map((t,i)=>{
        if (typeof t?.bv !== 'string') throw Error('缺少录播编号');
        const song = resolve(t,source,i+1,extra);
        return song ? {...t,name:song.name,sid:song.sid} : null;
      });
    }
    const named = name => ({name,sid:Object.hasOwn(data.songIds || {},name) ? data.songIds[name] : undefined});
    const wishlist = data.wishlist.map((n,i)=>resolve(named(n),'想听',i+1)?.name).filter(Boolean);
    const history = tracks(data.history,'最近听过').filter(Boolean);
    const queue = tracks(data.tracks,'队列');
    const valid = queue.filter(Boolean);
    const index = Math.max(0,valid.indexOf(queue[data.index]));
    const tapes = (data.tapes || []).map((t,i)=>{
      if (typeof t?.name !== 'string' || !t.name.trim()) throw Error('磁带格式无效');
      return {name:t.name,tracks:tracks(t.tracks,'磁带',{tape:t.name,number:i+1}).filter(Boolean)};
    });
    for (const [year,counts] of Object.entries(data.years || {})) {
      if (!/^20[0-9]{2}$/.test(year)) throw Error('年度记录格式无效');
      for (const [n,count] of Object.entries(counts)) {
        if (!Number.isSafeInteger(count) || count <= 0) throw Error('年度次数无效');
        const song = resolve(named(n),'年度',0,{year,count});
        if (song) {
          const bucket = years[year] ||= Object.create(null);
          bucket[song.name] = Math.max(bucket[song.name] || 0,count);
        }
      }
    }
    const prior = data.pending || [];
    if (!Array.isArray(prior) || prior.some(r=>typeof r?.name!=='string' || typeof r.reason!=='string'))
      throw Error('待核记录格式无效');
    return {matched,pending,clean:{wishlist,history,tapes,tracks:valid,index,years,
      pending:uniquePending(prior,pending)}};
  }

  Me.backup = () => {
    refreshLog();
    refreshTapes();
    const wishlist = Object.keys(wish());
    const names = new Set([...wishlist,...Object.values(log.years).flatMap(Object.keys)]);
    const songIds = Object.fromEntries([...names].map(n=>[n,D.findSong(n)?.sid]));
    return JSON.stringify({version:1,wishlist,songIds,...log});
  };
  const snapshot = () => JSON.stringify([LOG_KEY,WISH_KEY,TAPE_KEY].map(k=>localStorage.getItem(k)));
  Me.preview = raw => {
    refreshLog();
    refreshTapes();
    wishSet = null;
    const data = Array.isArray(raw) ? {version:1,wishlist:raw,history:[],tracks:[],index:0} : raw;
    if (data?.version!==1 || !Array.isArray(data.wishlist) || data.wishlist.length>5000 ||
        !Number.isInteger(data.index)) throw Error('无法识别这份档案');
    const result = inspect(data);
    const incoming = normalizeLog(result.clean);
    if (!result.matched && !incoming.pending.length) throw Error('档案中没有记录');
    return {matched:result.matched,pending:incoming.pending,incoming,names:result.clean.wishlist,
      stamp:snapshot(), replaces:incoming.tracks.length>0, previous:log.tracks.length};
  };
  Me.restore = (raw, stamp) => {
    if (stamp && snapshot()!==stamp) throw Error('档案已变动，请重新预览');
    const {incoming,names} = Me.preview(raw);
    const merged = [...new Set([...Object.keys(wish()), ...names])];
    const next = normalizeLog({ ...(incoming.tracks.length ? incoming : log), history: incoming.history.concat(log.history) });
    next.pending = uniquePending(log.pending,incoming.pending);
    next.tapes = mergeTapes(log.tapes, incoming.tapes);
    next.years = mergeYears(log.years, incoming.years);
    if (merged.length > 5000 || new Blob([JSON.stringify({...next,wishlist:merged})]).size > 1900000)
      throw Error('合并后档案过大，请先导出并整理本机记录');
    const encoded = checkTapes(next.tapes);
    const old = localStorage.getItem(LOG_KEY);
    if (wishRaw === undefined) throw Error('原清单无法读取，未覆盖本机数据');
    const oldWishes = localStorage.getItem(WISH_KEY);
    localStorage.setItem(LOG_KEY, playbackJSON(next));
    try {
      localStorage.setItem(WISH_KEY, JSON.stringify(merged));
      localStorage.setItem(TAPE_KEY, encoded);
      tapeSnapshot = encoded;
    } catch (e) {
      if (oldWishes == null) localStorage.removeItem(WISH_KEY); else localStorage.setItem(WISH_KEY, oldWishes);
      if (old == null) localStorage.removeItem(LOG_KEY); else localStorage.setItem(LOG_KEY, old);
      throw e;
    }
    log = next;
    logSnapshot = playbackJSON(next);
    wishSet = null;
    syncWishUi();
    changed();
    document.dispatchEvent(new Event("sui:tapes"));
  };

  /* 文档级一次委托：全站 [data-wish] 按钮共用，不在每个视图里重复绑定 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-wish]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    C.gestures.wish(b, Me.toggle(b.getAttribute('data-wish')));
  });

  /* ═══════ 播放队列 ═══════
     B站播放器是跨域 iframe，本站听不到「播完了」，所以队列是**手动**的：
     上一首 / 下一首由用户点，不假装能自动连播。 */
  var queue = { items: [], idx: -1 };

  function syncQueueUi() {
    var n = queue.items.length;
    var pos = document.getElementById('playerQueuePos');
    if (pos) pos.textContent = n ? (queue.idx + 1) + ' / ' + n : '';
    var prev = document.getElementById('playerPrev');
    var next = document.getElementById('playerNext');
    const toggle = document.getElementById('queueToggle');
    toggle.hidden = n < 2;
    const drawer = document.querySelector('.deck-drawer');
    if (toggle.hidden) {
      drawer.inert = true;
      toggle.setAttribute('aria-expanded','false');
    } else if (!drawer.inert) paintQueue();
    if (prev) prev.disabled = queue.idx <= 0;
    if (next) next.disabled = queue.idx >= n - 1;
  }

  function paintQueue() {
    const list = document.getElementById('deckQueue');
    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'save-tape';
    save.textContent = '＋ 保存为磁带';
    save.onclick = () => window.SUITapes.capture();
    list.replaceChildren(save, ...queue.items.map((song,i) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.dataset.index = i;
      item.setAttribute('aria-current', String(queue.idx === i));
      const take = D.defaultTake(song) || song.bili[0];
      const date = take.live || take.dt;
      item.textContent = (i+1) + '　' + song.name + (date ? ' · ' + date : '');
      item.title = item.textContent;
      const row = document.createElement('div');
      row.className = 'queue-row';
      row.append(item);
      function action(key, text) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.edit = key;
        button.textContent = text;
        button.setAttribute('aria-label', text + ' · ' + song.name);
        row.append(button);
      }
      if (i !== queue.idx) {
        if (i !== queue.idx + 1) action('next','下一首');
        action('remove','移除');
      }
      return row;
    }));
    const current = list.querySelector('[aria-current=true]');
    if (current) list.scrollTop = current.parentNode.offsetTop - 42;
  }

  const toggleQueue = document.getElementById('queueToggle');
  const drawer = document.querySelector('.deck-drawer');
  toggleQueue.addEventListener('click', () => {
    drawer.inert = !drawer.inert;
    toggleQueue.setAttribute('aria-expanded', String(!drawer.inert));
    if (!drawer.inert) paintQueue();
  });
  drawer.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const rows = drawer.querySelectorAll('[data-index]');
    const i = Number(e.target.closest('.queue-row')?.querySelector('[data-index]').dataset.index);
    const next = {ArrowUp:i-1, ArrowDown:i+1, Home:0, End:rows.length-1}[e.key];
    if (next == null || !Number.isInteger(i)) return;
    e.preventDefault();
    rows[Math.max(0,Math.min(rows.length-1,next))].focus();
  });
  drawer.addEventListener('click', e => {
    const action = e.target.closest('[data-edit]');
    if (action) {
      const i = Number(action.parentNode.querySelector('[data-index]').dataset.index);
      const mode = action.dataset.edit;
      const settle = C.gestures.queue(drawer, queue.items);
      const moved = queue.items.splice(i,1)[0];
      if (i < queue.idx) queue.idx--;
      if (mode === 'next') queue.items.splice(queue.idx + 1, 0, moved);
      syncQueueUi();
      savePlayback(C.currentTake().clip);
      const focus = mode === 'next' ? queue.idx + 1 : Math.min(i, queue.items.length - 1);
      const target = toggleQueue.hidden ? document.getElementById('playerMaximize') :
        drawer.querySelector('[data-index="' + focus + '"]');
      target.focus({preventScroll:true});
      if (!toggleQueue.hidden) target.scrollIntoView({block:'nearest'});
      if (!toggleQueue.hidden) settle(queue.items);
      C.toast(mode === 'next' ? '已设为下一首' : '已移出队列');
      return;
    }
    const item = e.target.closest('[data-index]');
    if (!item) return;
    toggleQueue.click();
    toggleQueue.focus({ preventScroll:true });
    if (queue.idx !== Number(item.dataset.index)) playAt(Number(item.dataset.index));
  });
  document.getElementById('playerPanel').addEventListener('keydown', e => {
    if (e.key === 'Escape' && !drawer.inert) {
      e.stopPropagation();
      toggleQueue.click();
      toggleQueue.focus();
    }
  });

  function playAt(i, bv) {
    var s = queue.items[i];
    if (!s) return false;
    bv = bv || D.defaultTake(s)?.bv;
    const index = bv ? s.bili.findIndex(c => c.bv === bv) : 0;
    if (index < 0 || C.unavailable(s,s.bili[index])) return false;
    queue.idx = i;
    C.openPlayer(s,index);
    syncQueueUi();
    return true;
  }

  window.SUIQueue = {
    /* songs 里可能有没歌切的歌 —— 队列只收能播的，原下标要重新对齐 */
    set: function (songs, idx, bv) {
      var want = (songs || [])[idx || 0];
      const nextItems = (songs || []).filter(D.canPlay);
      if (want && (bv || want.selectedTake || idx || !nextItems.length) && C.unavailable(want,bv ? want.bili?.find(c=>c.bv===bv) : D.defaultTake(want) || want.bili?.[0])) return false;
      if (!nextItems.length) return false;
      queue.items = nextItems;
      queue.idx = -1;

      var at = queue.items.indexOf(want);
      return playAt(at < 0 ? 0 : at, bv);
    },
    append(song, index) {
      const active = C.currentTake();
      const clip = song.bili[index];
      if (!active || !clip || C.unavailable(song,clip)) return;
      if (!queue.items.length) {
        queue.items = [active.song];
        queue.idx = 0;
      }
      if (queue.items.length >= 5000) { C.toast('队列已满'); return; }
      if (queue.items.some((item,i) => (i === queue.idx ? active.clip : D.defaultTake(item) || item.bili[0]).bv === clip.bv && item.name === song.name)) {
        C.toast('该录播已在队列中');
        return;
      }
      queue.items.push({ ...song, bili:[clip] });
      syncQueueUi();
      savePlayback(active.clip);
      C.gestures.appended();
      C.toast('已加入队尾 · 第 ' + queue.items.length + ' 首');
    },
    next: function () { return playAt(queue.idx + 1); },
    prev: function () { return playAt(queue.idx - 1); },
    play: function (i) { return playAt(i); },
    clear: function () { queue.items = []; queue.idx = -1; syncQueueUi(); },
    size: function () { return queue.items.length; },
    index: function () { return queue.idx; },
    items: function () { return queue.items.slice(); }
  };

  /* ═══════ 派生索引（惰性 + 模块级缓存）═══════ */
  var __idx = null;
  function index() {
    if (__idx) return __idx;
    var songs = D.songs();

    var songRows = songs.map(function (s) {
      return {
        s: s,
        lc: s.name.toLowerCase(),
        hay: [s.name, s.t, s.artist, (s.artists || []).join(' '), s.alt, (s.tags || []).join(' '),
              (s.en || []).join(' ')]
          .filter(Boolean).join(' ').toLowerCase()
      };
    });

    var am = {};
    songs.forEach(function (s) {
      var names = (s.artists && s.artists.length) ? s.artists : (s.artist ? [s.artist] : []);
      names.forEach(function (a) {
        if (!a) return;
        var o = am[a] || (am[a] = { name: a, lc: a.toLowerCase(), n: 0, c: 0 });
        o.n++;
        o.c += (s.count || 0);
      });
    });

    var raw = (D.requests() && D.requests().raw) || [];
    var um = {};
    raw.forEach(function (r) { if (r.a) um[r.a] = (um[r.a] || 0) + 1; });

    var dayIdx = D.dayIndex();
    var days = D.dayList().map(function (d) {
      return { date: d, lc: d, n: (dayIdx[d] || []).length };
    });

    __idx = {
      songs: songRows,
      artists: Object.keys(am).map(function (k) { return am[k]; }),
      audiences: Object.keys(um).map(function (k) { return { name: k, lc: k.toLowerCase(), n: um[k] }; }),
      days: days
    };
    return __idx;
  }

  function search(q) {
    q = (q || '').trim().toLowerCase();
    var ix = index();
    if (!q) {
      /* 空查询不留白板：给最近唱过的、唱得最多的、点得最多的、最近的场次 */
      return {
        songs: ix.songs.slice().sort(function (a, b) {
          return (a.s.last || '') < (b.s.last || '') ? 1 : -1;
        }).slice(0, 8),
        artists: ix.artists.slice().sort(function (a, b) { return b.c - a.c; }).slice(0, 5),
        audiences: ix.audiences.slice().sort(function (a, b) { return b.n - a.n; }).slice(0, 5),
        days: ix.days.slice(-5).reverse()
      };
    }
    var hits = find(q);
    return Object.fromEntries(groups.map(([key]) =>
      [key, hits[key].slice(0, key === 'songs' ? 10 : 5).map(item => item.row)]));
  }

  /* 顶栏检索：保持输入节点稳定，按需构建归一化索引。 */
  const head = document.querySelector('#globalSearch');
  const icon =
    '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.3"/><path d="m15.5 15.5 4.5 4.5"/></svg>';
  const groups = [
    ['songs', '歌曲'],
    ['artists', '原唱'],
    ['days', '演出日'],
    ['audiences', '观众'],
  ];
  const labels = Object.fromEntries(groups);
  const mx = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K');
  let query = '',
    recorded = false,
    scope = 'all',
    discovery;
  const songList = new Map();
  let cache;
  const makeKey = (v) =>
    String(v || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[〜～]/g, '~')
      .trim();
  const dateKey = (v) =>
    makeKey(v)
      .replace(/[年月/.]/g, '-')
      .replace(/[日-]$/, '')
      .replace(/-(\d)(?=-|$)/g, '-0$1');

  function makeIndex() {
    if (cache) return cache;
    const source = index();
    cache = Object.fromEntries(
      groups.map(([key]) => [
        key,
        source[key].map((row) => {
          const song = row.s;
          if (song) songList.set(String(song.i), song);
          return {
            row,
            name: makeKey(song?.name || row.name || row.date),
          };
        }),
      ]),
    );
    return cache;
  }
  function find(text) {
    const q = makeKey(text),
      dk = dateKey(text),
      songScore = D.songMatcher(q, true);
    const isDate = /^\d{2,4}(?:-\d{1,2}){0,2}$/.test(dk);
    const output = {};
    for (const [key] of groups) {
      const found = [];
      for (const item of makeIndex()[key]) {
        const { row, name } = item;
        if (recorded && !row.s?.bili?.length) continue;
        if (key === 'days') {
          if (!isDate) continue;
          const score = name === dk ? 110 : name.startsWith(dk) ? 65 : name.includes(dk) ? 60 : 0;
          if (score) found.push({ row, score });
          continue;
        }
        const score = row.s ? (!q && recorded ? 1 : songScore(row.s)) :
          name === q ? 120 : name.startsWith(q) ? 95 : name.includes(q) ? 78 : 0;
        if (score) found.push({ row, score });
      }
      found.sort(
        (a, b) =>
          b.score - a.score ||
          (b.row.s?.count || b.row.c || b.row.n || 0) - (a.row.s?.count || a.row.c || a.row.n || 0),
      );
      output[key] = found;
    }
    return output;
  }
  const action = (href, name, detail, cover = '') =>
    `<a class="pal-item" href="${esc(href)}">${cover}<span><strong>${esc(name)}</strong><small>${esc(detail)}</small></span></a>`;
  function row(key, item) {
    const { row: r } = item;
    if (key === 'songs') {
      const s = r.s;
      const href = C.buildHash('song', {}, encodeURIComponent(s.name));
      const art = s.art
        ? `<img class="pal-cover" src="${esc(s.art)}" alt="" width="39" height="39">`
        : '<span class="pal-cover pal-disc" aria-hidden="true">♫</span>';
      const meta = [s.artist, s.lang, `${s.count} 次演唱`].filter(Boolean).join(' · ');
      const sub = [s.works?.[0], s.t || s.aliases?.find(alias => alias.toLowerCase() === makeKey(query)), meta].filter(Boolean).join(' · ');
      const play = D.canPlay(s)
        ? `<button class="pal-play" type="button" data-pal-play="${s.i}" aria-label="试听 ${esc(s.name)}">▶</button>`
        : `<a class="pal-play" href="https://search.bilibili.com/all?keyword=${encodeURIComponent('岁己SUI ' + s.name + ' 歌切')}" target="_blank" rel="noopener" aria-label="在 B站搜索 ${esc(s.name)}">↗</a>`;
      const saved = window.SUIMe.has(s.name);
      return `<div class="pal-row">${action(href, s.name, sub, art)}<div class="pal-row-tools">${play}<button class="pal-wish ${saved ? 'is-on' : ''}" type="button" data-wish="${esc(s.name)}" aria-pressed="${saved}" aria-label="${saved ? '从想听清单移除' : '加入想听清单'} ${esc(s.name)}">${saved ? '♥' : '♡'}</button></div></div>`;
    }
    if (key === 'artists')
      return `<div class="pal-row">${action(C.buildHash('songs', { artist: r.name }), r.name, `${r.n} 首歌曲 · ${r.c} 次演唱`)}</div>`;
    if (key === 'days')
      return `<div class="pal-row">${action(C.buildHash('live', {}, r.date), r.date.replaceAll('-', '.'), `${r.n} 首歌曲 · 演出日`)}</div>`;
    return `<div class="pal-row">${action(C.buildHash('requests', { q: r.name, kind: 'total' }), r.name, `${r.n} 次点歌 · 观众`)}</div>`;
  }
  function sampleMarkup() {
    return `<div class="pal-suggest"><div><h3>从一首歌开始</h3><div class="pal-examples">${['孤独摇滚', '初恋', '2023年唱过的日语歌', '只唱过一次而且有录播的歌', D.dayList().at(-1)].map((v) => `<button type="button" data-pal-example="${v}">${v} <span aria-hidden="true">↗</span></button>`).join('')}</div></div><span class="sui-panel-art" aria-hidden="true"></span></div>`;
  }
  function notFound() {
    const near = D.nearTitles(query, recorded);
    if (near.length) return '<div class="pal-suggest"><div><h3>没有找到匹配结果，想找这些歌吗？</h3><div class="pal-examples">' +
      near.map(n => '<button type="button" data-pal-example="' + esc(n) + '">' + esc(n) + ' ↗</button>').join('') +
      '</div></div></div>';
    return `<div class="pal-suggest"><div><h3>没有找到匹配结果</h3><p>试试原唱、译名，或用“${D.dayList().at(-1)}”这样的日期找一场演出。</p>${scope === 'all' ? '' : '<button class="pal-link-button" type="button" data-pal-scope="all">搜索全部类型 →</button>'}</div><span class="sui-panel-art" aria-hidden="true"></span></div>`;
  }
  function searchBar(id) {
    return `<form class="pal-form" role="search"><button type="submit" class="pal-magnifier" aria-label="搜索">${icon}</button><label id="${id}Label" class="pal-sr" for="${id}">搜索歌名、作品、原唱、观众或演出日</label><input id="${id}" aria-labelledby="${id}Label" type="search" placeholder="搜索歌名、作品、原唱或日期" autocomplete="off" autocapitalize="none" spellcheck="false" aria-expanded="false" aria-controls="palResults"><button class="pal-clear" type="button" hidden aria-label="清空搜索">×</button><kbd>${mx()}</kbd></form><div class="pal-results" id="palResults" aria-label="搜索结果" role="region" hidden><div class="pal-tabs" role="group" aria-label="搜索范围">${[['all', '全部'], ...groups].map(([key, name]) => `<button type="button" data-pal-scope="${key}" aria-pressed="${scope === key}">${name}</button>`).join('')}<button type="button" data-recorded aria-pressed="false">有录播</button></div><div class="pal-status" role="status" aria-live="polite"></div><div class="pal-results-body"></div></div>`;
  }
  function view(root) {
    const input = root.querySelector('input'),
      panel = root.querySelector('.pal-results');
    const content = root.querySelector('.pal-results-body'),
      status = root.querySelector('.pal-status');
    const clear = root.querySelector('.pal-clear');
    let composing = false;
    let timer = 0;
    let pageSize = 12;
    let focusedFromOpen = false;
    let dateTrigger, previousSearch;
    function markTabs() {
      root.querySelector('[data-recorded]').setAttribute('aria-pressed', String(recorded));
      root
        .querySelectorAll('.pal-tabs [data-pal-scope]')
        .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.palScope === scope)));
    }
    function draw(expand = false) {
      if (!expand) {
        pageSize = scope === 'days' ? 31 : 12;
        panel.scrollTop = 0;
      }
      clearTimeout(timer);
      timer = 0;
      clear.hidden = !input.value;
      markTabs();
      if (!query.trim() && !recorded) {
        status.hidden = true;
        content.innerHTML = withDiscovery();
        return;
      }
      const found = find(query);
      if (scope === 'days') found.days.sort((a,b) => a.row.date.localeCompare(b.row.date));
      const keys = (scope === 'all' ? groups.map((g) => g[0]) : [scope]).filter((key) => found[key].length);
      if (scope === 'all') keys.sort((a, b) => found[b][0].score - found[a][0].score);
      const count = keys.reduce((n, key) => n + found[key].length, 0);
      status.hidden = false;
      const intent = (scope === 'songs' || scope === 'all') && D.songIntent(query);
      status.textContent = `${D.fmtInt(count)} 项结果` + (intent ? '　' + intent.labels.join(' · ') : '');
      if (intent && (intent.year || intent.score)) {
        const link = document.createElement('a');
        link.className = 'il';
        link.href = C.buildHash('songs', {q:query, recorded:recorded ? '1' : ''});
        link.textContent = intent.year ? ' 在曲库调整范围 →' : ' 在曲库排序 →';
        status.append(link);
      }
      content.innerHTML = count
        ? keys
            .map((key) => {
              const list = found[key],
                limit = scope === 'all' ? 5 : pageSize;
              const more = list.length > limit;
              const footer =
                more && scope === 'all'
                  ? `<button type="button" class="pal-more" data-pal-scope="${key}">查看全部${labels[key]} →</button>`
                  : more
                    ? '<button type="button" class="pal-more" data-more>加载更多 →</button>'
                    : '';
              return `<section class="pal-group" data-g="${key}"><h3>${labels[key]} <small>${D.fmtInt(list.length)}</small></h3>${list
                .slice(0, limit)
                .map((it) => row(key, it))
                .join('')}${footer}</section>`;
            })
            .join('')
        : notFound();
    }
    function open({ focus = false, preservePage = false } = {}) {
      input.value = query;
      panel.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      document.documentElement.classList.add('is-pal');

      draw(preservePage);
      if (focus) {
        focusedFromOpen = true;
        input.focus({ preventScroll: true });
        focusedFromOpen = false;
      }
    }
    function close() {
      if (previousSearch) {
        ({ query, scope, recorded, pageSize } = previousSearch);
        input.value = query;
        clear.hidden = !query;
        previousSearch = null;
      }
      dateTrigger = null;
      clearTimeout(timer);
      panel.hidden = true;
      delete panel.dataset.restored;
      content.replaceChildren();
      input.setAttribute('aria-expanded', 'false');
      document.documentElement.classList.remove('is-pal');
    }
    function changed() {
      query = input.value;
      if (panel.hidden) {
        open();
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(draw, 65);
    }
    input.addEventListener('click', () => {
      if (panel.hidden) open();
    });
    input.addEventListener('focus', () => {
      if (!focusedFromOpen && panel.hidden) open();
    });
    input.addEventListener('compositionstart', () => {
      composing = true;
      clearTimeout(timer);
    });
    input.addEventListener('compositionend', () => {
      composing = false;
      changed();
    });
    input.addEventListener('input', (event) => {
      if (!composing && !event.isComposing) changed();
    });
    root.querySelector('form').addEventListener('submit', (event) => {
      event.preventDefault();
      if (composing) return;
      if (panel.hidden) {
        open({ focus: true });
        return;
      }
      if (!query.trim() && !recorded) {
        input.focus();
        return;
      }
      draw();
      content.querySelector('.pal-item')?.click();
    });
    root.addEventListener('keydown', (event) => {
      if (event.isComposing || composing || panel.hidden) return;
      if (event.key === 'Escape' && !panel.hidden) {
        event.preventDefault();
        event.stopPropagation();
        const trigger = dateTrigger;
        close();
        input.blur();
        trigger?.focus({ preventScroll:true });
      }
      if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
      if (timer) {
        clearTimeout(timer);
        timer = 0;
        draw();
      }
      const hits = [...content.querySelectorAll('.pal-item')];
      const current = hits.indexOf(document.activeElement);
      if (!hits.length || (document.activeElement !== input && current < 0)) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const from = current < 0 && step < 0 ? 0 : current;
      hits[(from + step + hits.length) % hits.length].focus();
    });
    root.addEventListener('click', (event) => {
      const target = event.target.closest('button,a');
      if (!target) return;
      if (target.hasAttribute('data-more')) {
        const next = pageSize;
        pageSize += 24;
        draw(true);
        content.querySelectorAll('.pal-item')[next]?.focus();
        return;
      }
      if (target.matches('.pal-clear')) {
        recorded = false;
        query = '';
        input.value = '';
        scope = 'all';
        draw();
        input.focus();
      }
      if (target.hasAttribute('data-recorded')) {
        recorded = !recorded;
        scope = recorded ? 'songs' : 'all';
        draw();
      }
      if (target.dataset.palScope) {
        if (target.dataset.palScope !== 'songs') recorded = false;
        scope = target.dataset.palScope;
        draw();
        if (!target.isConnected) input.focus();
      }
      if (target.dataset.palExample) {
        scope = recorded ? 'songs' : 'all';
        query = target.dataset.palExample;
        input.value = query;
        draw();
        input.focus();
      }
      if (target.dataset.palPlay) {
        const song = songList.get(target.dataset.palPlay);
        close();
        if (song && D.canPlay(song)) C.openPlayer(song, song.bili.indexOf(D.defaultTake(song)));
      }
      // 跨页时由路由钩子收起，保留旧画面供共享元素取样。
      if (target.matches('a[href^="#"]') && target.hash === location.hash) close();
    });
    function snapshot() {
      return { query, scope, recorded, pageSize, scrollTop: panel.scrollTop };
    }

    function restore(state) {
      ({ query, scope, recorded, pageSize } = state);
      panel.dataset.restored = '';
      open({ preservePage: true });
      panel.scrollTop = state.scrollTop;
    }

    function openDays(month, trigger) {
      previousSearch = snapshot();
      dateTrigger = trigger;
      scope = 'days';
      recorded = false;
      query = month;
      open({focus:true});
      input.select();
    }
    return { root, input, panel, open, openDays, close, snapshot, restore };
  }

  const drawFrom = (items, previous) => {
    if (items.length < 2) return items[0];
    const eligible = items.filter((item) => item !== previous);
    return eligible[Math.floor(Math.random() * eligible.length)];
  };
  let playable;
  function refreshDiscovery() {
    playable ||= D.songs().filter(D.canPlay);
    discovery = { song: drawFrom(playable, discovery?.song), date: drawFrom(D.dayList(), discovery?.date) };
  }
  function withDiscovery() {
    if (!discovery) refreshDiscovery();
    const { song, date } = discovery;
    if (!song || !date) return sampleMarkup();
    return (
      sampleMarkup() +
      `<section class="pal-discover"><div><h3>随手发现</h3><button type="button" data-pal-pick>换一组 ↻</button></div><div class="pal-discover-links"><a href="${esc(C.buildHash('song', {}, encodeURIComponent(song.name)))}"><small>抽一首</small><strong>${esc(song.name)}</strong></a><a href="${esc(C.buildHash('live', {}, date))}"><small>抽一场</small><strong>${esc(date.replaceAll('-', '.'))}</strong></a></div></section>`
    );
  }

  head.innerHTML = searchBar('palInput');
  const more = document.querySelector('.mobile-more');
  function closeMore() { more.open = false; }
  more.addEventListener('click', event => {
    const item = event.target.closest('button, a');
    if (!item) return;
    closeMore();
    more.querySelector('summary').focus();
    if (item.dataset.trigger) document.getElementById(item.dataset.trigger).click();
  });
  for (const type of ['pointerdown', 'focusin']) {
    document.addEventListener(type, event => {
      if (more.open && !more.contains(event.target)) closeMore();
    });
  }
  more.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeMore();
      more.querySelector('summary').focus();
    }
  });
  C.onRoute(closeMore);
  const nav = document.querySelector('#siteNav');
  for (const [id, name] of [
    ['globalRandom', '盲盒抽歌'],
    ['globalContribute', '我要补充'],
  ]) {
    const extra = document.createElement('button');
    extra.className = 'pal-nav-action';
    extra.type = 'button';
    extra.setAttribute('aria-label', name);
    extra.textContent = id === 'globalRandom' ? '盲盒' : '补充';
    extra.addEventListener('click', () => document.getElementById(id).click());
    nav.appendChild(extra);
  }
  const panelView = view(head);
  const narrow = matchMedia('(max-width: 600px)');
  const syncPlaceholder = () => {
    panelView.input.placeholder = narrow.matches ? '搜歌、原唱' : '歌名、作品、原唱或日期';
  };
  narrow.addEventListener('change', syncPlaceholder);
  syncPlaceholder();
  head.addEventListener('click', (event) => {
    if (!event.target.closest('[data-pal-pick]')) return;
    refreshDiscovery();
    panelView.open();
    head.querySelector('[data-pal-pick]').focus();
  });
  document.addEventListener('pointerdown', (event) => {
    if (!head.contains(event.target) && !panelView.panel.hidden) panelView.close();
  });
  document.addEventListener('focusin', (event) => {
    if (!head.contains(event.target) && !panelView.panel.hidden) panelView.close();
  });
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.isComposing || (!event.ctrlKey && !event.metaKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (document.querySelector('.overlay:not(.closing)')) return;
      if (panelView.panel.hidden) panelView.open({ focus: true });
      else {
        panelView.close();
        panelView.input.blur();
      }
    },
    true,
  );
  C.onRoute(() => {
    panelView.close();
    panelView.input.value = query;
  });
  if (window.visualViewport) {
    const height = () => document.documentElement.style.setProperty('--pal-vh', `${visualViewport.height}px`);
    visualViewport.addEventListener('resize', height);
    height();
  }

  window.SUIPalette = {
    index, search, open: () => panelView.open({ focus: true }), close: panelView.close,
    openDays: panelView.openDays, snapshot: panelView.snapshot, restore: panelView.restore
  };

  var pPrev = document.getElementById('playerPrev');
  var pNext = document.getElementById('playerNext');
  if (pPrev) pPrev.addEventListener('click', function () { window.SUIQueue.prev(); });
  if (pNext) pNext.addEventListener('click', function () { window.SUIQueue.next(); });

  /* 页面里已经渲染好的想听按钮 / 队列计数，在脚本加载完这一刻对齐一次 */
  syncWishUi();
  syncQueueUi();
})();
