'use strict';
/* QIDUEL — client salons & matchmaking (PROMPT 006).
   Local : réel, hors ligne, un seul téléphone.
   Online : autorité serveur Supabase. Tant que config.js est vide, aucun
   faux salon, aucun faux joueur : l'étape de branchement est affichée. */
(() => {
  const L = QIDUEL_LOBBIES;
  const etat = L.etatOnline(typeof QIDUEL_ONLINE !== 'undefined' ? QIDUEL_ONLINE : null);
  const jeuxLancables = () => QIDUEL_CATALOGUE.JEUX.filter((j) => QIDUEL_CATALOGUE.estLancable(j));
  const optionsJeux = (sel) => jeuxLancables().map((j) =>
    '<option value="' + j.id + '"' + (j.id === sel ? ' selected' : '') + '>' + esc(j.icone + ' ' + j.nom) + ' (' + j.joueursMin + '–' + j.joueursMax + ')</option>').join('');
  const optionsVariantes = () => Object.entries(LIB_VAR).map(([v, l]) => '<option value="' + v + '">' + esc(l) + '</option>').join('');
  /* Entrée générique : uniquement des moteurs online réels. Avant, elle
     créait/rejoignait des salons sans écran de jeu : l'hôte partait seul
     dans son module, les invités restaient dans ce lobby générique. */
  const JEUX_ONLINE = [
    { valeur: 'soiree|trio-encheres', nom: '🎉 Compose ton Trio', min: 2, max: 2 },
    { valeur: 'soiree|compose5-stats', nom: '🎉 Compose ton Five', min: 2, max: 2 },
    { valeur: 'soiree|five-500-silhouettes', nom: '🎉 Five silhouettes 500 M€', min: 2, max: 8 },
    { valeur: 'soiree|bracket-debat', nom: '🎉 Bracket débat', min: 2, max: 12 },
    { valeur: 'soiree|draft20', nom: '🎉 Draft aveugle 20 €', min: 2, max: 8 },
    { valeur: 'soiree|xi-aveugle', nom: '🎉 XI à l’aveugle (football)', min: 2, max: 6 },
    { valeur: 'catalogue300|006', nom: '🎮 QCM éclair', min: 2, max: 12 },
    { valeur: 'foot-imposteur|imposteur', nom: '🕵️ Imposteur Football', min: 4, max: 12 },
  ];
  const optionsJeuxOnline = () => JEUX_ONLINE.map((j) =>
    '<option value="' + j.valeur + '">' + esc(j.nom) + ' (' + j.min + '–' + j.max + ')</option>').join('');
  const optionsUniversOnline = () =>
    '<option value="football">⚽ Le stade</option><option value="anime">★ L’arène shōnen</option>' +
    '<option value="cinema">🎬 La salle obscure</option>';
  function choixOnline(valeur, univers) {
    const jeu = JEUX_ONLINE.find((j) => j.valeur === valeur) || JEUX_ONLINE[0];
    const [gameId, variante] = jeu.valeur.split('|');
    const u = ['football', 'anime', 'cinema'].includes(univers) ? univers : 'football';
    return { jeu, gameId, univers: u,
      variante: gameId === 'soiree' ? variante + '|' + u
        : gameId === 'catalogue300' ? ({ football: 'F', anime: 'A', cinema: 'C' }[u] + variante)
        : variante };
  }
  const bandeauOnline = etat.branche ? '' :
    '<p class="salon-alerte">🌐 <b>Online pas encore branché.</b> Il manque une étape compte : créer le projet Supabase gratuit <b>eMovie</b> (séparé de NOETIQ), appliquer le schéma fourni, puis coller URL + clé publishable dans <code>config.js</code>. En attendant, aucun faux salon : le <b>mode local</b> ci-dessous est réel et jouable tout de suite.</p>';

  /* ---------- Client online Supabase (REST + RPC d'autorité) ---------- */
  const Online = {
    session: (() => { try { return JSON.parse(localStorage.getItem('emovie-online-session') || 'null'); } catch { return null; } })(),
    async auth() {
      if (this.session && this.session.access_token && this.session.expires_at &&
          this.session.expires_at * 1000 > Date.now() + 60000) return this.session;
      if (this.session && this.session.refresh_token) {
        const rr = await fetch(QIDUEL_ONLINE.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          headers: { apikey: QIDUEL_ONLINE.publishableKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: this.session.refresh_token }),
        });
        if (rr.ok) { this.session = await rr.json();
          try { localStorage.setItem('emovie-online-session', JSON.stringify(this.session)); } catch {}
          return this.session; }
      }
      const r = await fetch(QIDUEL_ONLINE.supabaseUrl + '/auth/v1/signup', {
        method: 'POST',
        headers: { apikey: QIDUEL_ONLINE.publishableKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: {} }),
      });
      if (!r.ok) throw new Error('Connexion invité refusée par Supabase');
      this.session = await r.json();
      try { localStorage.setItem('emovie-online-session', JSON.stringify(this.session)); } catch {}
      return this.session;
    },
    async rpc(nom, args = {}) {
      const s = await this.auth();
      const r = await fetch(QIDUEL_ONLINE.supabaseUrl + '/rest/v1/rpc/' + nom, {
        method: 'POST',
        headers: { apikey: QIDUEL_ONLINE.publishableKey, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new Error((data && (data.message || data.hint)) || 'Erreur serveur');
      return data;
    },
  };
  const exigerOnline = () => { if (!etat.branche) { toast('Online pas encore branché : voir l’étape Supabase'); return false; } return true; };

  /* ---------- Feuille Créer ---------- */
  $('#feuille-creer').innerHTML =
    '<h2 id="t-creer">Créer une partie en ligne</h2>' + bandeauOnline +
    '<form id="form-creer" class="salon-form">' +
    '<label>Ton pseudo<input id="c-pseudo" maxlength="20" autocomplete="off" placeholder="Pseudo"></label>' +
     '<label>Jeu<select id="c-jeu">' + optionsJeuxOnline() + '</select></label>' +
    '<label>Visibilité<select id="c-visibilite"><option value="prive">Privé (code)</option><option value="public">Public</option><option value="invitation">Invitation uniquement</option></select></label>' +
    '<label>Joueurs max<input id="c-max" type="number" min="2" max="12" value="8"></label>' +
    '<label>Équipes<select id="c-equipes"><option value="individuel">Individuel</option><option value="choix">Choix libre</option><option value="auto">Automatique</option><option value="duel-1v1">1 contre 1</option><option value="equilibrees">Équilibrées</option><option value="multi">Plusieurs équipes</option></select></label>' +
     '<label>Univers<select id="c-variante">' + optionsUniversOnline() + '</select></label>' +
    '<label>Durée de manche (secondes)<input id="c-duree" type="number" min="5" max="600" value="60"></label>' +
    '<label>Difficulté<select id="c-difficulte"><option value="1">Facile</option><option value="2" selected>Moyenne</option><option value="3">Expert</option></select></label>' +
    '<button class="btn btn-creer" type="submit">Créer le salon</button></form>' +
    '<p class="salon-note">Code court partageable par lien WhatsApp. Le serveur reste autorité sur scores, rôles secrets et chrono.</p>' +
    '<button class="fermer" type="button" data-fermer>Fermer</button>';

  /* ---------- Feuille Rejoindre ---------- */
  $('#feuille-rejoindre').innerHTML =
    '<h2 id="t-rejoindre">Rejoindre une partie</h2>' + bandeauOnline +
    '<form id="form-rejoindre" class="salon-form">' +
    '<label>Ton pseudo<input id="r-pseudo" maxlength="20" autocomplete="off" placeholder="Pseudo"></label>' +
    '<label>Code du salon<input id="r-code" maxlength="6" autocomplete="off" placeholder="ABC234" style="text-transform:uppercase"></label>' +
    '<button class="btn btn-rejoindre" type="submit">Rejoindre par code</button></form>' +
    '<div class="salon-actions">' +
    '<button class="btn btn-local" type="button" id="r-publics">🌍 Salons publics</button>' +
    '<button class="btn btn-local" type="button" id="r-matchmaking">⚡ Matchmaking automatique</button></div>' +
    '<div id="r-liste-publics"></div>' +
    '<p class="salon-note">Lien d’invitation : ouvre le lien de ton ami, le code se remplit tout seul. Salon complet, fermé ou introuvable : message clair, jamais d’attente silencieuse.</p>' +
    '<button class="fermer" type="button" data-fermer>Fermer</button>';

  /* ---------- Feuilles Lobby + Matchmaking (créées dynamiquement) ---------- */
  document.body.insertAdjacentHTML('beforeend',
    '<section class="feuille feuille-large" id="feuille-salon" aria-labelledby="t-salon"><div id="salon-contenu"></div>' +
    '<button class="fermer" type="button" data-fermer>Fermer</button></section>' +
    '<section class="feuille" id="feuille-matchmaking" aria-labelledby="t-mm"><h2 id="t-mm">⚡ Matchmaking</h2>' + bandeauOnline +
    '<form id="form-mm" class="salon-form"><label>Ton pseudo<input id="mm-pseudo" maxlength="20" autocomplete="off" placeholder="Pseudo"></label>' +
     '<label>Jeu<select id="mm-jeu">' + optionsJeuxOnline() + '</select></label>' +
     '<label>Univers<select id="mm-variante">' + optionsUniversOnline() + '</select></label>' +
    '<label>Joueurs voulus<input id="mm-nb" type="number" min="2" max="12" value="4"></label>' +
    '<label>Difficulté<select id="mm-difficulte"><option value="1">Facile</option><option value="2" selected>Moyenne</option><option value="3">Expert</option></select></label>' +
    '<button class="btn btn-creer" type="submit">Chercher des joueurs</button></form>' +
    '<div id="mm-etat" role="status"></div>' +
    '<button class="fermer" type="button" data-fermer>Fermer</button></section>');
  $$('#feuille-salon [data-fermer], #feuille-matchmaking [data-fermer], #feuille-creer [data-fermer], #feuille-rejoindre [data-fermer]')
    .forEach((b) => b.addEventListener('click', fermerFeuille));

  /* ---------- Lobby en ligne (quand branché) ---------- */
  let salonOnline = null, pollTimer = null, signatureLobby = null;
  function chargerScript(src, suite) {
    const sc = document.createElement('script'); sc.src = src; sc.onload = suite;
    sc.onerror = suite; document.body.appendChild(sc);
  }
  function fermerSalonsGeneriques() {
    clearInterval(pollTimer); pollTimer = null; salonOnline = null; signatureLobby = null;
    ['feuille-salon', 'feuille-rejoindre', 'feuille-creer', 'feuille-matchmaking']
      .forEach((id) => { const f = document.getElementById(id);
        if (f) f.classList.remove('ouvert'); });
  }
  /* Route unique lobby -> partie : quel que soit le bouton utilisé pour
     créer/rejoindre (accueil, code, public, matchmaking, lien), tout le
     monde atterrit dans le même module de jeu que l'hôte. */
  function routerSalon(snap) {
    const jeuId = snap.parametres.jeuId, variante = snap.parametres.variante;
    const info = { roomId: snap.id, code: snap.code, variante };
    if (jeuId === 'soiree') {
      fermerSalonsGeneriques();
      const ouvrir = () => window.EMOVIE_SOIREE &&
        window.EMOVIE_SOIREE.ouvrirSalonOnline(info);
      if (window.EMOVIE_SOIREE) ouvrir();
      else chargerScript('compose.js', () => chargerScript('soiree.js', ouvrir));
      return true;
    }
    if (jeuId === 'catalogue300' && /^[FAC]\d{3}$/.test(variante || '')) {
      fermerSalonsGeneriques();
      const ouvrir = () => window.EMOVIE_CATALOGUE300 &&
        window.EMOVIE_CATALOGUE300.ouvrirSalonOnline(info);
      if (window.EMOVIE_CATALOGUE300) ouvrir();
      else if (window.EMOVIE_CHARGER_CATALOGUE300) window.EMOVIE_CHARGER_CATALOGUE300(ouvrir);
      else chargerScript('catalogue300.js', ouvrir);
      return true;
    }
    if (jeuId === 'foot-imposteur' && window.EMOVIE_IMPOSTEUR_ONLINE) {
      fermerSalonsGeneriques();
      window.EMOVIE_IMPOSTEUR_ONLINE.ouvrirSalon(info);
      return true;
    }
    return false;
  }
  function rendreLobbyOnline(snap) {
    const moi = snap.joueurs.find((j) => j.moi);
    $('#salon-contenu').innerHTML =
      '<h2 id="t-salon">Salon ' + esc(snap.code) + '</h2>' +
      '<p class="salon-note">' + esc(snap.parametres.jeuId) + ' · ' + esc(snap.parametres.visibilite) + ' · ' +
      snap.joueurs.length + '/' + snap.parametres.joueursMax + ' joueurs · variante ' + esc(LIB_VAR[snap.parametres.variante] || snap.parametres.variante) + '</p>' +
      '<div class="salon-actions"><button class="btn btn-local" id="s-inviter" type="button">🔗 Copier le lien d’invitation</button>' +
      '<button class="btn btn-local" id="s-pret" type="button">' + (moi && moi.pret ? '✅ Prêt' : 'Je suis prêt') + '</button></div>' +
      '<ul class="liste-joueurs">' + snap.joueurs.map((j) =>
        '<li><span class="pastille-joueur">' + esc(j.avatar || (j.pseudo || '?')[0]) + '</span><span>' + esc(j.pseudo) +
        (j.role === 'hote' ? ' 👑 hôte' : '') + (j.equipe ? ' · ' + esc(j.equipe) : '') +
        (j.pret ? ' · prêt' : '') + (j.connexion !== 'connecte' ? ' · absent' : '') + '</span></li>').join('') + '</ul>' +
      '<div class="chat-salon">' + snap.chat.map((m) => '<p>' + (m.type === 'systeme'
        ? '<i>' + esc(m.texte) + '</i>' : '<b>' + esc(m.pseudo) + '</b> ' + esc(m.texte)) + '</p>').join('') + '</div>' +
      '<form id="form-chat" class="joueur-ligne"><input id="chat-texte" maxlength="280" placeholder="Message au salon… 😀"><button type="submit">Envoyer</button></form>' +
      '<p class="salon-alerte">Ce salon ancien n’a pas de moteur de partie en ligne. ' +
      'Quitte-le et crée une partie depuis un jeu marqué « En ligne ».</p>' +
      '<button class="btn btn-local" id="s-quitter" type="button">Quitter le salon</button>';
    $('#s-inviter').addEventListener('click', async () => {
      const lien = L.lienInvitation(location.href, snap.code);
      try { await navigator.clipboard.writeText(lien); toast('Lien copié : colle-le dans WhatsApp'); }
      catch { toast(lien); }
    });
    $('#s-pret').addEventListener('click', async () => { await Online.rpc('qiduel_set_ready', { p_room: snap.id, p_ready: !(moi && moi.pret) }); rafraichirLobby(); });
    $('#form-chat').addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = $('#chat-texte').value.trim(); if (!t) return;
      try { await Online.rpc('qiduel_send_chat', { p_room: snap.id, p_body: t }); $('#chat-texte').value = ''; rafraichirLobby(); }
      catch (err) { toast(err.message); }
    });
    $('#s-quitter').addEventListener('click', async () => {
      clearInterval(pollTimer);
      try { await Online.rpc('qiduel_leave_room', { p_room: snap.id }); } catch {}
      salonOnline = null; fermerFeuille(); toast('Tu as quitté le salon');
    });
  }
  async function rafraichirLobby() {
    if (!salonOnline) return;
    try {
      let snap = await Online.rpc('qiduel_room_snapshot', { p_room: salonOnline });
      if (snap && snap.room) { // schéma Supabase appliqué : { me, room, players, chat }
        const r = snap.room;
        snap = { id: r.id, code: r.code, statut: r.status,
          parametres: { jeuId: r.game_id, visibilite: r.visibility, joueursMin: r.players_min,
            joueursMax: r.players_max, variante: r.variant },
          joueurs: (snap.players || []).map((j) => ({ id: j.user_id, pseudo: j.pseudo, avatar: j.avatar,
            role: j.role, equipe: j.team, pret: j.ready, connexion: j.connection, moi: j.user_id === snap.me })),
          chat: (snap.chat || []).map((m) => ({ type: m.kind, pseudo: m.pseudo, texte: m.body })) };
      }
      if (routerSalon(snap)) return;
      Online.rpc('qiduel_heartbeat', { p_room: snap.id }).catch(() => {});
      const signature = JSON.stringify([snap.statut, snap.parametres,
        snap.joueurs.map((j) => [j.pseudo, j.pret, j.role, j.connexion]), snap.chat]);
      if (signature === signatureLobby) return;
      signatureLobby = signature;
      rendreLobbyOnline(snap);
    } catch (err) { toast(err.message); }
  }
  function ouvrirLobbyOnline(roomId) {
    salonOnline = roomId;
    ouvrirFeuille('feuille-salon');
    rafraichirLobby();
    clearInterval(pollTimer);
    pollTimer = setInterval(rafraichirLobby, 2000);
  }

  $('#form-creer').addEventListener('submit', async (e) => {
    e.preventDefault(); if (!exigerOnline()) return;
    const pseudo = $('#c-pseudo').value.trim(); if (!pseudo) { toast('Choisis un pseudo'); return; }
    try {
      const choix = choixOnline($('#c-jeu').value, $('#c-variante').value);
      if (choix.variante.startsWith('xi-aveugle') && choix.univers !== 'football') {
        toast('XI à l’aveugle : football uniquement'); return; }
      const r = await Online.rpc('qiduel_create_room', {
        p_pseudo: pseudo, p_game_id: choix.gameId, p_visibility: $('#c-visibilite').value,
        p_players_min: choix.jeu.min,
        p_players_max: Math.min(choix.jeu.max, Math.max(choix.jeu.min, Number($('#c-max').value))),
        p_teams_mode: 'individuel', p_variant: choix.variante,
        p_round_seconds: Number($('#c-duree').value), p_difficulty: Number($('#c-difficulte').value),
      });
      ouvrirLobbyOnline(r.room_id || r.id);
    } catch (err) { toast(err.message); }
  });
  $('#form-rejoindre').addEventListener('submit', async (e) => {
    e.preventDefault(); if (!exigerOnline()) return;
    const pseudo = $('#r-pseudo').value.trim(), code = $('#r-code').value.trim().toUpperCase();
    if (!pseudo) { toast('Choisis un pseudo'); return; }
    if (!L.codeValide(code)) { toast(L.ERREURS.INTROUVABLE); return; }
    try {
      const r = await Online.rpc('qiduel_join_room', { p_code: code, p_pseudo: pseudo });
      ouvrirLobbyOnline(r.room_id || r.id);
    } catch (err) { toast(err.message); }
  });
  $('#r-publics').addEventListener('click', async () => {
    if (!exigerOnline()) return;
    try {
      const liste = await Online.rpc('qiduel_public_rooms', {});
      $('#r-liste-publics').innerHTML = liste.length ? liste.map((s) =>
        '<p class="salon-note">' + esc(s.code) + ' · ' + esc(s.game_id) + ' · ' + s.players + '/' + s.max +
        ' <button type="button" data-code-public="' + esc(s.code) + '">Rejoindre</button></p>').join('')
        : '<p class="salon-note">Aucun salon public ouvert. Crée le tien ou lance le matchmaking.</p>';
      $$('[data-code-public]').forEach((b) => b.addEventListener('click', () => { $('#r-code').value = b.dataset.codePublic; }));
    } catch (err) { toast(err.message); }
  });
  $('#r-matchmaking').addEventListener('click', () => ouvrirFeuille('feuille-matchmaking'));

  /* Matchmaking en ligne : file visuelle, annulable, repli après 45 s. */
  let mmTimer = null, mmId = null;
  $('#form-mm').addEventListener('submit', async (e) => {
    e.preventDefault(); if (!exigerOnline()) return;
    const pseudo = $('#mm-pseudo').value.trim(); if (!pseudo) { toast('Choisis un pseudo'); return; }
    try {
      const choix = choixOnline($('#mm-jeu').value, $('#mm-variante').value);
      if (choix.variante.startsWith('xi-aveugle') && choix.univers !== 'football') {
        toast('XI à l’aveugle : football uniquement'); return; }
      const r = await Online.rpc('qiduel_enqueue_matchmaking', {
        p_pseudo: pseudo, p_game: choix.gameId, p_variant: choix.variante,
        p_difficulty: Number($('#mm-difficulte').value),
        p_wanted: Math.min(choix.jeu.max, Math.max(choix.jeu.min, Number($('#mm-nb').value))),
      });
      mmId = r.id;
      const debut = Date.now();
      $('#mm-etat').innerHTML = '<p>🔎 Recherche de joueurs… <span id="mm-compte">0</span>s ' +
        '<button type="button" id="mm-annuler">Annuler</button></p>';
      $('#mm-annuler').addEventListener('click', async () => {
        clearInterval(mmTimer);
        try { await Online.rpc('qiduel_cancel_matchmaking', { p_id: mmId }); } catch {}
        $('#mm-etat').innerHTML = '<p>Recherche annulée.</p>';
      });
      clearInterval(mmTimer);
      mmTimer = setInterval(async () => {
        const sec = Math.floor((Date.now() - debut) / 1000);
        const c = $('#mm-compte'); if (c) c.textContent = sec;
        try {
          const s = await Online.rpc('qiduel_matchmaking_status', { p_id: mmId });
          if (s.statut === 'trouve' && s.room_id) { clearInterval(mmTimer); ouvrirLobbyOnline(s.room_id); }
          else if (sec >= 45) {
            clearInterval(mmTimer);
            $('#mm-etat').innerHTML = '<p>Aucun groupe complet trouvé. Pas d’attente infinie :</p>' +
              '<div class="salon-actions"><button class="btn btn-local" id="mm-prive" type="button">Créer un salon privé</button>' +
              '<button class="btn btn-local" id="mm-local" type="button">Jouer en local</button></div>';
            $('#mm-prive').addEventListener('click', () => ouvrirFeuille('feuille-creer'));
            $('#mm-local').addEventListener('click', () => ouvrirFeuille('feuille-local'));
          }
        } catch (err) { clearInterval(mmTimer); toast(err.message); }
      }, 2000);
    } catch (err) { toast(err.message); }
  });

  /* Lien d'invitation : #rejoindre=CODE préremplit le code. */
  const codeLien = L.codeDepuisLien(location.hash);
  if (codeLien) { $('#r-code').value = codeLien; $('#code').value = codeLien; ouvrirFeuille('feuille-rejoindre'); }
  $('#form-code').addEventListener('submit', (e) => {
    const code = $('#code').value.trim().toUpperCase();
    if (L.codeValide(code)) $('#r-code').value = code;
  });

  /* ---------- Lobby LOCAL réel (hors ligne, un téléphone) ---------- */
  const local = { salon: null, jeuId: 'quiz-foot-express' };
  const feuilleLocal = $('#feuille-local');
  feuilleLocal.insertAdjacentHTML('beforeend',
    '<div class="salon-local"><h3>🏠 Lobby local — hors ligne, ce téléphone</h3>' +
    '<p class="salon-note">Clairement local : aucun serveur, aucune connexion requise. Équipes, prêts et lancement ci-dessous.</p>' +
    '<label>Jeu<select id="l-jeu">' + optionsJeux(local.jeuId) + '</select></label>' +
    '<label>Équipes<select id="l-equipes"><option value="individuel">Individuel</option><option value="choix">Choix libre</option><option value="auto">Automatique</option><option value="duel-1v1">1 contre 1</option><option value="equilibrees">Équilibrées</option><option value="multi">Plusieurs équipes</option></select></label>' +
    '<label>Variante<select id="l-variante">' + optionsVariantes() + '</select></label>' +
    '<div id="l-lobby"></div>' +
    '<button class="btn btn-creer" id="l-lancer" type="button">▶ Lancer la partie locale</button></div>');
  function reconstruireLobbyLocal() {
    const jeu = QIDUEL_CATALOGUE.JEUX.find((j) => j.id === $('#l-jeu').value) || jeuxLancables()[0];
    local.jeuId = jeu.id;
    const mode = $('#l-equipes').value;
    local.salon = L.creerSalon({ jeuId: jeu.id, transport: 'local', visibilite: 'prive',
      joueursMin: jeu.joueursMin, joueursMax: mode === 'duel-1v1' ? 2 : jeu.joueursMax,
      modeEquipes: mode, variante: $('#l-variante').value, difficulte: jeu.difficulte });
    joueurs.slice(0, local.salon.parametres.joueursMax).forEach((nom) => {
      try { local.salon.rejoindre({ pseudo: nom }); } catch {}
    });
    if (mode !== 'individuel') local.salon.repartirEquipes();
    rendreLobbyLocal();
  }
  function rendreLobbyLocal() {
    const s = local.salon; if (!s) return;
    const snap = s.instantane();
    $('#l-lobby').innerHTML =
      '<p class="salon-note">Code local ' + esc(snap.code) + ' (ce téléphone seulement) · ' +
      snap.joueurs.length + ' joueur(s), minimum ' + snap.parametres.joueursMin + '</p>' +
      '<ul class="liste-joueurs">' + snap.joueurs.map((j) =>
        '<li><span class="pastille-joueur">' + esc(j.avatar || (j.pseudo || '?')[0]) + '</span><span>' + esc(j.pseudo) +
        (j.role === 'hote' ? ' 👑' : '') + (j.equipe ? ' · ' + esc(j.equipe) : '') + '</span>' +
        '<button type="button" data-pret-local="' + j.id + '">' + (j.pret ? '✅ Prêt' : 'Prêt ?') + '</button></li>').join('') + '</ul>' +
      '<div class="chat-salon">' + snap.chat.slice(-6).map((m) => '<p><i>' + esc(m.texte) + '</i></p>').join('') + '</div>';
    $$('[data-pret-local]').forEach((b) => b.addEventListener('click', () => {
      const j = s.joueur(b.dataset.pretLocal); s.setPret(j.id, !j.pret); rendreLobbyLocal();
    }));
  }
  ['l-jeu', 'l-equipes', 'l-variante'].forEach((id) => $('#' + id).addEventListener('change', reconstruireLobbyLocal));
  $('#form-joueur').addEventListener('submit', () => setTimeout(reconstruireLobbyLocal, 0));
  $('#liste-joueurs').addEventListener('click', () => setTimeout(reconstruireLobbyLocal, 0));
  $('#l-lancer').addEventListener('click', () => {
    reconstruireLobbyLocal();
    const s = local.salon;
    s.presents().forEach((j) => s.setPret(j.id, true));
    try {
      const lancement = s.lancer(s.hote().id);
      window.QIDUEL_NOTIFS?.recevoir({type:'partie-commence',cle:'local-start|'+lancement.jeuId+'|'+Date.now(),titre:'La partie locale commence',jeuId:lancement.jeuId,action:{kind:'ouvrir-local'}});
      fermerFeuille();
      if (window.QIDUEL_LANCER) window.QIDUEL_LANCER(lancement.jeuId);
    } catch (err) { toast(err.message + ' Ajoute des joueurs ci-dessus.'); }
  });
  reconstruireLobbyLocal();

  /* Réglages : état du branchement, honnête. */
  const reglages = $('#feuille-reglages');
  reglages.insertAdjacentHTML('beforeend',
    '<p class="salon-note">🌐 Online : ' + (etat.branche ? 'branché à Supabase.' :
    'pas encore branché. Étape restante : créer le projet Supabase gratuit eMovie, appliquer le schéma, remplir config.js (URL + clé publishable).') +
    ' eMovie : The Game · salons & matchmaking, local réel.</p>');
})();
