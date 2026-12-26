'use strict';
/* eMovie — Imposteur Football online, chacun son téléphone.
   Serveur Supabase autorité : sujet, imposteur, phases, votes, scores.
   Tant que config.js est vide : aucun faux salon, message honnête. */
(function (global) {
  var branche = typeof QIDUEL_ONLINE !== 'undefined' && QIDUEL_ONLINE.supabaseUrl && QIDUEL_ONLINE.publishableKey;
  var session = null, roomId = null, codeSalon = null, timer = null, dernierEtat = null;
  var pollEnCours = false, pollEchecs = 0, pollProchain = 0, pollErreur = '';
  var indiceBrouillon = '', envoiEnCours = false;
  try {
    var reprise = JSON.parse(localStorage.getItem('emovie-imposteur-salon') || 'null');
    if (reprise) { roomId = reprise.roomId; codeSalon = reprise.code; }
  } catch (e) {}

  function esc(s) { return String(s == null ? '—' : s).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function feuille() {
    var f = document.querySelector('#feuille-imposteur-online');
    if (!f) {
      f = document.createElement('section');
      f.className = 'feuille feuille-large'; f.id = 'feuille-imposteur-online';
      document.body.appendChild(f);
    }
    f.classList.add('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.add('ouvert');
    return f;
  }
  function arreterPoll() { clearInterval(timer); timer = null;
    pollEnCours = false; pollEchecs = 0; pollProchain = 0; }
  function fermer(f) {
    arreterPoll();
    f.classList.remove('ouvert');
    var fond = document.querySelector('#fond'); if (fond) fond.classList.remove('ouvert');
  }
  function sauverSession() {
    try { localStorage.setItem('emovie-online-session', JSON.stringify(session)); } catch (e) {}
  }
  function sauverSalon() {
    try {
      if (roomId) localStorage.setItem('emovie-imposteur-salon', JSON.stringify({ roomId: roomId, code: codeSalon }));
      else localStorage.removeItem('emovie-imposteur-salon');
    } catch (e) {}
  }
  /* Erreurs joueur traduites : jamais de code serveur brut à l'écran. */
  function erreurJoueur(err) {
    var brut = String((err && (err.message || err.msg || err.hint)) || err || '');
    var bas = brut.toLowerCase(), statut = err && err.statut;
    if (statut === 404 || /pgrst202|schema cache|could not find the function|does not exist/.test(bas))
      return 'Imposteur en ligne bientôt. Réessaie plus tard ou joue en local.';
    if (/failed to fetch|network|load failed/.test(bas))
      return 'Connexion impossible pour le moment, réessaie dans un instant.';
    if (statut === 429 || bas.indexOf('rate limit') >= 0 || bas.indexOf('trop de tentatives') >= 0)
      return 'Trop de tentatives, attends une minute puis réessaie.';
    if (statut === 401 || statut === 403 || /jwt|invalid refresh|refresh token|session.*expir/.test(bas))
      return 'Ta session a expiré, reconnecte-toi.';
    if (/duplicate key|violates|constraint|column|syntax|permission denied|row-level/.test(bas))
      return 'Oups, ça n’a pas marché. Réessaie dans un instant.';
    if (/[àâéèêëîïôöùûüç]/i.test(brut) ||
        /^(salon|joueur|action|pas assez|tous les|il faut|ce salon|partie|imposteur|connexion requise|aucune manche|manche déjà|lance d’abord|ton indice|indice)/i.test(brut))
      return brut;
    return 'Oups, ça n’a pas marché. Réessaie dans un instant.';
  }
  function sessionLiee(sess) { return !!(sess && sess.user &&
    (sess.user.email || (sess.user.identities || []).length ||
     sess.user.is_anonymous === false)); }
  function lireSession() {
    try { return JSON.parse(localStorage.getItem('emovie-online-session') || 'null'); }
    catch (e) { return null; }
  }
  function sessionValide(sess) { return !!(sess && sess.access_token && sess.expires_at &&
    sess.expires_at * 1000 > Date.now() + 60000); }
  /* Auth partagée : window.EMOVIE_AUTH si présent, sinon session relue
     dans localStorage à chaque auth. Refresh dédupliqué. Jamais de nouvel
     invité si une session existe et que son refresh échoue. */
  var authEnCours = null;
  function auth() {
    if (authEnCours) return authEnCours;
    authEnCours = (async function () {
      var A = global.EMOVIE_AUTH;
      if (A) {
        var fn = typeof A === 'function' ? A
          : (A.auth || A.assurerSession || A.getSession || A.session);
        if (fn) {
          var res = await fn.call(A);
          var sess = res && (res.session || res);
          if (sess && sess.access_token) { session = sess; return session; }
          session = lireSession();
          if (sessionValide(session)) return session;
          if (!session) throw new Error('Ta session a expiré, reconnecte-toi.');
        }
      }
      session = lireSession(); // relue à chaque auth, jamais le cache du module
      if (sessionValide(session)) return session;
      if (session && session.refresh_token) {
        var rr = null;
        try {
          rr = await fetch(QIDUEL_ONLINE.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', {
            method: 'POST',
            headers: { apikey: QIDUEL_ONLINE.publishableKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: session.refresh_token }),
          });
        } catch (e) {}
        if (rr && rr.ok) { session = await rr.json(); sauverSession(); return session; }
        throw new Error(sessionLiee(session)
          ? 'Ta session a expiré, reconnecte-toi.'
          : 'Connexion impossible pour le moment, réessaie dans un instant.');
      }
      if (session) throw new Error('Ta session a expiré, reconnecte-toi.');
      var r;
      try {
        r = await fetch(QIDUEL_ONLINE.supabaseUrl + '/auth/v1/signup', {
          method: 'POST',
          headers: { apikey: QIDUEL_ONLINE.publishableKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: {} }),
        });
      } catch (e) { throw new Error('Connexion impossible pour le moment, réessaie dans un instant.'); }
      if (!r.ok) throw new Error('Connexion impossible pour le moment, réessaie dans un instant.');
      session = await r.json(); sauverSession();
      return session;
    })().finally(function () { authEnCours = null; });
    return authEnCours;
  }
  async function rpc(nom, args) {
    var A = global.EMOVIE_AUTH;
    if (A && typeof A.rpc === 'function') {
      try { return await A.rpc(nom, args || {}); }
      catch (e) { throw new Error(erreurJoueur(e)); }
    }
    var s = await auth();
    var r;
    try {
      r = await fetch(QIDUEL_ONLINE.supabaseUrl + '/rest/v1/rpc/' + nom, {
        method: 'POST',
        headers: { apikey: QIDUEL_ONLINE.publishableKey, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify(args || {}),
      });
    } catch (e) { throw new Error(erreurJoueur(e)); }
    var data = await r.json().catch(function () { return null; });
    if (!r.ok) { var err = new Error((data && (data.message || data.hint)) || '');
      err.statut = r.status; throw new Error(erreurJoueur(err)); }
    return data;
  }
  /* Double soumission : garde + boutons désactivés pendant l'appel. */
  function verrouiller(f, promesse) {
    var boutons = f ? Array.prototype.slice.call(f.querySelectorAll('button')) : [];
    boutons.forEach(function (b) { b.disabled = true; });
    return Promise.resolve(promesse).finally(function () {
      boutons.forEach(function (b) { if (b.isConnected) b.disabled = false; }); });
  }

  function ouvrir() {
    var f = feuille();
    if (!branche) {
      f.innerHTML = '<h2>🕵️ Imposteur Football en ligne</h2>' +
        '<p class="salon-alerte">🌐 <b>Pas encore branché.</b> Le jeu online est prêt côté code, mais le projet Supabase eMovie n’existe pas encore et <code>config.js</code> est vide. Aucun faux salon en attendant : le mode local sur un téléphone marche déjà.</p>' +
        '<p>4 à 12 joueurs, chacun son téléphone. Tous voient le même footballeur secret sauf l’imposteur. Indices, discussion, vote secret, révélation. Bon vote +100, imposteur non démasqué +150.</p>' +
        '<button class="fermer" type="button" id="io-fermer">Fermer</button>';
      f.querySelector('#io-fermer').onclick = function () { fermer(f); };
      return;
    }
    if (roomId) { rendreSalon(f); demarrerPoll(f); return; }
    var pseudo = '';
    try { pseudo = (JSON.parse(localStorage.getItem('qiduel-joueurs-locaux') || '[]')[0]) || ''; } catch (e) {}
    f.innerHTML = '<h2>🕵️ Imposteur Football en ligne</h2>' +
      '<p>4 à 12 joueurs, chacun son téléphone. Crée un salon et partage le code, ou rejoins celui d’un ami.</p>' +
      '<label>Ton pseudo<input class="rech-input" id="io-pseudo" maxlength="20" value="' + esc(pseudo) + '" autocomplete="off"></label>' +
      '<button class="btn btn-creer" type="button" id="io-creer">Créer un salon</button>' +
      '<label>Code du salon<input class="rech-input" id="io-code" maxlength="6" autocomplete="off" style="text-transform:uppercase" placeholder="ABC234"></label>' +
      '<button class="btn btn-rejoindre" type="button" id="io-rejoindre">Rejoindre par code</button>' +
      '<p id="io-erreur" role="alert"></p><button class="fermer" type="button" id="io-fermer">Fermer</button>';
    f.querySelector('#io-fermer').onclick = function () { fermer(f); };
    function erreur(e) { f.querySelector('#io-erreur').textContent = '⚠️ ' + erreurJoueur(e); }
    f.querySelector('#io-creer').onclick = async function () {
      if (envoiEnCours) return;
      var p = f.querySelector('#io-pseudo').value.trim(); if (!p) return erreur(new Error('Choisis un pseudo'));
      envoiEnCours = true;
      try {
        var r = await verrouiller(f, rpc('qiduel_create_room', { p_pseudo: p, p_game_id: 'foot-imposteur', p_visibility: 'prive',
          p_players_min: 4, p_players_max: 12, p_teams_mode: 'individuel', p_variant: 'imposteur', p_round_seconds: 60, p_difficulty: 2 }));
        roomId = r.room_id; codeSalon = r.code; sauverSalon(); rendreSalon(f); demarrerPoll(f);
      } catch (e) { erreur(e); } finally { envoiEnCours = false; }
    };
    f.querySelector('#io-rejoindre').onclick = async function () {
      if (envoiEnCours) return;
      var p = f.querySelector('#io-pseudo').value.trim();
      var c = f.querySelector('#io-code').value.trim().toUpperCase();
      if (!p) return erreur(new Error('Choisis un pseudo'));
      if (!c) return erreur(new Error('Entre le code du salon'));
      envoiEnCours = true;
      try {
        var r = await verrouiller(f, rpc('qiduel_join_room', { p_code: c, p_pseudo: p }));
        roomId = r.room_id; codeSalon = r.code; sauverSalon(); rendreSalon(f); demarrerPoll(f);
      } catch (e) { erreur(e); } finally { envoiEnCours = false; }
    };
  }

  function demarrerPoll(f) {
    if (global.EMOVIE_PRESENCE && roomId) global.EMOVIE_PRESENCE.demarrer(roomId, rpc);
    clearInterval(timer);
    timer = setInterval(function () {
      if (f.classList.contains('ouvert') && !pollEnCours && Date.now() >= pollProchain)
        rendreSalon(f, true);
    }, 2000);
    if (!global.__emovieImposteurFermeture) {
      global.__emovieImposteurFermeture = function (e) {
        var id = e && e.detail && (e.detail.id || e.detail.feuille);
        if (!id || id === 'feuille-imposteur-online') arreterPoll();
      };
      document.addEventListener('emovie:feuille-fermee',
        global.__emovieImposteurFermeture);
    }
    if (global.__emovieImposteurFocus) {
      document.removeEventListener('visibilitychange', global.__emovieImposteurFocus);
      global.removeEventListener('focus', global.__emovieImposteurFocus); }
    global.__emovieImposteurFocus = function () {
      if (roomId && f.classList.contains('ouvert') &&
          document.visibilityState !== 'hidden') { dernierEtat = null; rendreSalon(f); } };
    document.addEventListener('visibilitychange', global.__emovieImposteurFocus);
    global.addEventListener('focus', global.__emovieImposteurFocus);
  }

  async function rendreSalon(f, silencieux) {
    if (pollEnCours) return;
    pollEnCours = true;
    var room = roomId;
    var snap, etat;
    try {
      snap = await rpc('qiduel_room_snapshot', { p_room: roomId });
      if (snap && snap.room) { // schéma Supabase appliqué : { me, room, players, chat }
        snap = { code: snap.room.code, statut: snap.room.status,
          joueurs: (snap.players || []).map(function (j) { return { id: j.user_id, pseudo: j.pseudo,
            avatar: j.avatar, role: j.role, pret: j.ready, connexion: j.connection, moi: j.user_id === snap.me }; }) };
      }
      etat = await rpc('emovie_imposteur_etat', { p_room: roomId });
      rpc('qiduel_heartbeat', { p_room: roomId }).catch(function () {});
    } catch (e) {
      pollEnCours = false;
      pollEchecs++;
      pollProchain = Date.now() + Math.min(15000, 2000 * 2 ** pollEchecs);
      pollErreur = '⚠️ ' + erreurJoueur(e) + ' Nouvelle tentative automatique…';
      if (silencieux) {
        var zPoll = f.querySelector('#io-poll-erreur');
        if (zPoll) zPoll.textContent = pollErreur;
        return;
      }
      if (!silencieux) {
        f.innerHTML = '<h2>🕵️ Imposteur Football</h2><p role="alert">⚠️ ' + esc(erreurJoueur(e)) + '</p>' +
          '<button class="btn btn-local" type="button" id="io-reessayer">Réessayer</button> ' +
          '<button class="suggestion" type="button" id="io-oublier">Oublier ce salon</button>' +
          '<button class="fermer" type="button" id="io-fermer">Fermer</button>';
        f.querySelector('#io-fermer').onclick = function () { fermer(f); };
        f.querySelector('#io-reessayer').onclick = function () { rendreSalon(f); };
        f.querySelector('#io-oublier').onclick = function () { roomId = null; codeSalon = null; sauverSalon(); ouvrir(); };
      }
      return;
    }
    pollEnCours = false;
    if (roomId !== room) return; // fermé / quitté entre-temps
    pollEchecs = 0; pollProchain = 0; pollErreur = '';
    codeSalon = snap.code; sauverSalon();
    if (['ferme', 'fermé', 'expire', 'expiré', 'closed', 'expired']
        .indexOf(String(snap.statut || '').toLowerCase()) >= 0) {
      arreterPoll(); dernierEtat = null;
      f.innerHTML = '<h2>🕵️ Salon ' + esc(snap.code) + '</h2>' +
        '<p class="salon-alerte">' +
        (String(snap.statut).toLowerCase().indexOf('exp') === 0
          ? 'Ce salon a expiré. Demande un nouveau code à ton ami ou crée un salon.'
          : 'Ce salon est fermé. Crée un nouveau salon ou rejoins-en un autre.') +
        '</p><button class="btn btn-local" type="button" id="io-sortir">Sortir du salon</button>' +
        '<button class="fermer" type="button" id="io-fermer">Fermer</button>';
      f.querySelector('#io-fermer').onclick = function () { fermer(f); };
      f.querySelector('#io-sortir').onclick = async function () {
        this.disabled = true;
        if (global.EMOVIE_PRESENCE) global.EMOVIE_PRESENCE.arreter(roomId);
        try { await rpc('qiduel_leave_room', { p_room: roomId }); } catch (e) {}
        roomId = null; codeSalon = null; sauverSalon(); ouvrir();
      };
      return;
    }
    var moi = snap.joueurs.find(function (j) { return j.moi; });
    var hote = moi && moi.role === 'hote';
    var phase = etat.phase;
    if (phase !== 'indices') indiceBrouillon = '';
    var ancienIndice = f.querySelector('#io-indice');
    if (ancienIndice) indiceBrouillon = ancienIndice.value;
    var indiceFocus = ancienIndice && document.activeElement === ancienIndice;
    var signature = JSON.stringify([snap.statut, snap.joueurs.map(function (j) {
        return [j.pseudo, j.pret, j.connexion, j.role]; }),
      phase, etat.manche, etat.indices, etat.revelation,
      (etat.joueurs || []).map(function (j) { return [j.a_vu, j.a_indice, j.a_vote, j.score]; })]);
    if (silencieux && signature === dernierEtat) return;
    dernierEtat = signature;

    var corps = '<h2>🕵️ Salon ' + esc(snap.code) + '</h2>' +
      '<p class="salon-note">Partage ce code à tes amis. ' + snap.joueurs.length + '/12 joueurs, minimum 4.</p>' +
      '<ul class="liste-joueurs">' + snap.joueurs.map(function (j) {
        return '<li><span class="pastille-joueur">' + esc(j.avatar || '?') + '</span><span>' + esc(j.pseudo) +
          (j.role === 'hote' ? ' 👑 hôte' : '') + (j.moi ? ' (toi)' : '') +
          (j.connexion !== 'connecte' ? ' · absent' : '') + '</span></li>'; }).join('') + '</ul>';

    if (phase === 'attente') {
      corps += '<div class="salon-actions"><button class="btn btn-local" type="button" id="io-pret">' +
        (moi && moi.pret ? '✅ Prêt' : 'Je suis prêt') + '</button></div>';
      if (hote) corps += '<button class="btn btn-creer" type="button" id="io-lancer">▶ Lancer la manche (4 joueurs minimum, tous prêts)</button>';
      else corps += '<p>En attente de l’hôte…</p>';
    } else if (phase === 'secret') {
      corps += etat.mon_secret.imposteur
        ? '<h3>🎭 Tu es l’imposteur</h3><p>Tu ne connais pas le joueur secret. Écoute les indices et bluffe.</p>'
        : '<h3>🤫 Joueur secret</h3><p class="partie-grand">' + esc(etat.mon_secret.sujet) + '</p><p>' + esc(etat.mon_secret.club) + ' · ne dis jamais son nom.</p>';
      var jeVu = (etat.joueurs || []).some(function (j) { return j.moi && j.a_vu; });
      corps += jeVu ? '<p>En attente des autres joueurs…</p>'
        : '<button class="btn-partie" type="button" id="io-vu">J’ai vu, je cache</button>';
    } else if (phase === 'indices') {
      var jeIndice = (etat.joueurs || []).some(function (j) { return j.moi && j.a_indice; });
      corps += '<h3>✍️ Ton indice</h3><p>Un indice sur le joueur secret, sans son nom ni son prénom. +10 pts.</p>' +
        (jeIndice ? '<p>Indice envoyé. En attente des autres…</p>'
          : '<input class="rech-input" id="io-indice" maxlength="80" autocomplete="off" placeholder="Ton indice" value="' + esc(indiceBrouillon) + '">' +
            '<button class="btn-partie" type="button" id="io-envoyer-indice">Envoyer mon indice</button>');
    } else if (phase === 'discussion') {
      corps += '<h3>💬 Discussion</h3><ol class="classement-partie">' + etat.indices.map(function (i) {
        return '<li><span><b>' + esc(i.pseudo) + '</b></span><small>' + esc(i.texte) + '</small></li>'; }).join('') + '</ol>' +
        '<p>Discutez à voix haute ou dans votre groupe. Ne dites jamais le nom du joueur secret.</p>' +
        (hote ? '<button class="btn-partie" type="button" id="io-ouvrir-vote">Ouvrir le vote secret</button>' : '<p>L’hôte ouvrira le vote.</p>');
    } else if (phase === 'vote') {
      var jeVote = (etat.joueurs || []).some(function (j) { return j.moi && j.a_vote; });
      corps += '<h3>🗳️ Qui est l’imposteur ?</h3><p>Vote secret. Démasqué seulement si les votes contre lui dépassent la moitié des joueurs.</p>' +
        (jeVote ? '<p>Vote envoyé. En attente des autres…</p>'
          : '<div class="choix-partie">' + snap.joueurs.filter(function (j) { return !j.moi; }).map(function (j) {
              return '<button type="button" data-vote="' + esc(j.id) + '">' + esc(j.pseudo) + '</button>'; }).join('') + '</div>');
    } else if (phase === 'revelation') {
      var r = etat.revelation;
      corps += '<h3>' + (r.demasque ? '🎯 Imposteur démasqué !' : '🎭 L’imposteur s’en sort !') + '</h3>' +
        '<p>C’était <b>' + esc(r.imposteur_pseudo) + '</b>. Joueur secret : <b>' + esc(r.sujet) + '</b> (' + esc(r.club) + '). ' +
        r.votes_contre + ' vote(s) contre lui, il en fallait ' + r.seuil + ' sur ' + r.joueurs + '.</p>' +
        '<ol class="classement-partie">' + r.scores.slice().sort(function (a, b) { return b.score - a.score; }).map(function (s) {
          return '<li><span>' + esc(s.pseudo) + '</span><b>' + s.score + ' pts</b></li>'; }).join('') + '</ol>' +
        '<ol class="classement-partie">' + r.votes.map(function (v) {
          return '<li><span>' + esc(v.votant) + '</span><small>a voté ' + esc(v.cible) + '</small></li>'; }).join('') + '</ol>' +
        (hote ? '<button class="btn-partie" type="button" id="io-revanche">Revanche</button>' : '<p>L’hôte peut lancer la revanche.</p>');
    }
    if (hote && phase !== 'attente' && phase !== 'revelation')
      corps += '<button class="suggestion" type="button" id="io-forcer">Un téléphone a disparu : avancer la phase</button>';
    corps += '<p id="io-erreur" role="alert"></p>' +
      '<p class="salon-note" id="io-poll-erreur" role="status">' + esc(pollErreur) + '</p>' +
      '<button class="btn btn-local" type="button" id="io-quitter">Quitter le salon</button>' +
      '<button class="fermer" type="button" id="io-fermer">Fermer (reprendre plus tard)</button>';
    f.innerHTML = corps;
    var champIndice = f.querySelector('#io-indice');
    if (champIndice) {
      champIndice.addEventListener('input', function () { indiceBrouillon = champIndice.value; });
      if (indiceFocus) { champIndice.focus({ preventScroll: true });
        champIndice.setSelectionRange(champIndice.value.length, champIndice.value.length); }
    }
    function erreur(e) { var z = f.querySelector('#io-erreur'); if (z) z.textContent = '⚠️ ' + erreurJoueur(e); }
    async function agir(action) {
      if (envoiEnCours) return; envoiEnCours = true;
      try { await verrouiller(f, typeof action === 'function' ? action() : action); dernierEtat = null; rendreSalon(f); }
      catch (e) { erreur(e); } finally { envoiEnCours = false; }
    }
    f.querySelector('#io-fermer').onclick = function () { fermer(f); };
    f.querySelector('#io-quitter').onclick = async function () {
      if (envoiEnCours) return; envoiEnCours = true; arreterPoll();
      if (global.EMOVIE_PRESENCE) global.EMOVIE_PRESENCE.arreter(roomId);
      try { await verrouiller(f, rpc('qiduel_leave_room', { p_room: roomId })); } catch (e) {}
      envoiEnCours = false;
      roomId = null; codeSalon = null; sauverSalon(); fermer(f);
    };
    var b;
    if ((b = f.querySelector('#io-pret'))) b.onclick = function () {
      agir(function () { return rpc('qiduel_set_ready', { p_room: roomId, p_ready: !(moi && moi.pret) }); }); };
    if ((b = f.querySelector('#io-lancer'))) b.onclick = async function () {
      if (envoiEnCours) return; envoiEnCours = true;
      try {
        if (snap.joueurs.length < 4) throw new Error('Imposteur Football : il faut 4 à 12 joueurs présents avant de lancer.');
        if (!snap.joueurs.every(function (j) { return j.pret || j.role === 'hote'; }))
          throw new Error('Tous les joueurs doivent être prêts avant de lancer.');
        if (snap.statut === 'lobby') await rpc('qiduel_start_game', { p_room: roomId });
        await rpc('emovie_imposteur_demarrer', { p_room: roomId });
        dernierEtat = null; rendreSalon(f);
      } catch (e) { erreur(e); } finally { envoiEnCours = false; }
    };
    if ((b = f.querySelector('#io-vu'))) b.onclick = function () { agir(function () { return rpc('emovie_imposteur_vu', { p_room: roomId }); }); };
    if ((b = f.querySelector('#io-envoyer-indice'))) b.onclick = function () {
      agir(function () { return rpc('emovie_imposteur_indice', { p_room: roomId, p_texte: f.querySelector('#io-indice').value }); }); };
    if ((b = f.querySelector('#io-ouvrir-vote'))) b.onclick = function () { agir(function () { return rpc('emovie_imposteur_ouvrir_vote', { p_room: roomId }); }); };
    if ((b = f.querySelector('#io-forcer'))) b.onclick = function () { agir(function () { return rpc('emovie_imposteur_forcer', { p_room: roomId }); }); };
    if ((b = f.querySelector('#io-revanche'))) b.onclick = function () { agir(function () { return rpc('emovie_imposteur_demarrer', { p_room: roomId }); }); };
    f.querySelectorAll('[data-vote]').forEach(function (btn) {
      btn.onclick = function () { agir(function () { return rpc('emovie_imposteur_vote', { p_room: roomId, p_cible: btn.dataset.vote }); }); };
    });
  }

  function ouvrirSalon(info) {
    if (!info || !info.roomId) return false;
    roomId = info.roomId; codeSalon = info.code; dernierEtat = null; sauverSalon();
    var f = feuille(); rendreSalon(f); demarrerPoll(f); return true;
  }
  global.EMOVIE_IMPOSTEUR_ONLINE = { ouvrir: ouvrir, ouvrirSalon: ouvrirSalon, branche: branche };
})(typeof window !== 'undefined' ? window : globalThis);
