'use strict';
/* eMovie — partage des résultats en image (screenshot premium).
   S'accroche aux écrans de verdict existants sans modifier les moteurs :
   bouton injecté sous chaque classement/verdict, image canvas 1080x1350,
   partage natif avec fichier si possible, sinon téléchargement + légende copiée.
   v59 : classement sur deux lignes (nom + points, détail en dessous, aucun
   chevauchement), terrain orienté attaque en haut / gardien en bas avec les
   vraies positions du DOM et des noms lisibles. */
(function (global) {
  var URL_JEU = 'https://emovie-the-game.github.io/eMovie-The-Game/';
  /* Positions 4-3-3 [x%, y%] dans l'ordre gardien → attaque, attaque en
     haut (y petit), gardien en bas (y grand) — mêmes coords que le terrain
     du jeu (XI_TERRAIN dans soiree.js). */
  var POS_XI = [[50, 91], [13, 74], [36, 79], [64, 79], [87, 74], [50, 58],
    [30, 42], [70, 42], [14, 19], [50, 11], [86, 19]];
  var POS_5 = [[50, 88], [27, 66], [73, 50], [27, 27], [73, 13]];
  var POS_3 = [[27, 71], [50, 44], [73, 17]];

  function propre(t, max) {
    t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
    return t.length > (max || 90) ? t.slice(0, (max || 90) - 1) + '…' : t;
  }
  function nombre(v, defaut) {
    v = parseFloat(v);
    return isFinite(v) ? Math.max(0, Math.min(100, v)) : defaut;
  }
  function normaliser(d) {
    d = d || {};
    var equipeBrute = (Array.isArray(d.equipe) ? d.equipe : []).slice(0, 11);
    var posDefaut = equipeBrute.length > 5 ? POS_XI
      : (equipeBrute.length === 5 ? POS_5 : POS_3);
    return {
      jeu: propre(d.jeu || 'eMovie: The Game', 60),
      titre: propre(d.titre || 'Partie terminée !', 90),
      sousTitre: propre(d.sousTitre || '', 90),
      classement: (Array.isArray(d.classement) ? d.classement : []).slice(0, 8)
        .map(function (x) {
          if (typeof x === 'string') return { nom: propre(x, 60), detail: '', points: '' };
          var detail = propre(x.detail || '', 70);
          var points = propre(x.points || x.score || '', 24);
          /* Ancien format : le score était passé dans detail (« 320 pts »). */
          if (!points && /^\d[\d\s.,]*\s*pts?$/i.test(detail)) { points = detail; detail = ''; }
          return { nom: propre(x.nom || x.pseudo || '', 60), detail: detail, points: points };
        }).filter(function (x) { return x.nom; }),
      equipe: equipeBrute.map(function (x, i) {
        var pos = posDefaut[Math.min(i, posDefaut.length - 1)] || [50, 50];
        if (typeof x === 'string')
          return { nom: propre(x, 40), code: '', x: pos[0], y: pos[1] };
        return { nom: propre(x.nom || '', 40), code: propre(x.code || '', 6),
          x: nombre(x.x, pos[0]), y: nombre(x.y, pos[1]) };
      }).filter(function (x) { return x.nom || x.code; }),
      equipeTitre: propre(d.equipeTitre || '', 60)
    };
  }
  function legende(d) {
    d = normaliser(d);
    return '🏆 ' + d.titre + '\n' + d.jeu + ' — à toi de faire mieux !\n👉 ' + URL_JEU;
  }
  function decouper(ctx, texte, largeurMax) {
    var mots = String(texte).split(' '), lignes = [], ligne = '';
    mots.forEach(function (m) {
      var essai = ligne ? ligne + ' ' + m : m;
      if (ctx.measureText(essai).width > largeurMax && ligne) { lignes.push(ligne); ligne = m; }
      else ligne = essai;
    });
    if (ligne) lignes.push(ligne);
    return lignes.slice(0, 3);
  }
  /* Tronque avec … pour tenir dans largeurMax à la police courante. */
  function tenir(ctx, texte, largeurMax) {
    texte = String(texte);
    if (ctx.measureText(texte).width <= largeurMax) return texte;
    while (texte.length > 1 && ctx.measureText(texte + '…').width > largeurMax)
      texte = texte.slice(0, -1);
    return texte + '…';
  }
  function arrondi(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  /* Nom lisible sur le terrain : nom complet si court, sinon nom de famille
     (avec particule : De Bruyne, Van Dijk…), jamais d'initiales. */
  function nomTerrain(nom) {
    nom = propre(nom, 40);
    var mots = nom.split(' ');
    if (mots.length < 2) return nom;
    var particules = ['de', 'di', 'da', 'dos', 'du', 'van', 'von', 'der', 'den', 'le', 'la', 'al'];
    var avant = mots[mots.length - 2].toLowerCase();
    return particules.indexOf(avant) >= 0
      ? mots[mots.length - 2] + ' ' + mots[mots.length - 1]
      : mots[mots.length - 1];
  }
  function dessiner(canvas, brut) {
    var d = normaliser(brut), W = 1080, H = 1350;
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    var fond = ctx.createLinearGradient(0, 0, W, H);
    fond.addColorStop(0, '#2E1A52'); fond.addColorStop(.55, '#160B2E'); fond.addColorStop(1, '#0A3D22');
    ctx.fillStyle = fond; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#FFD94D'; ctx.lineWidth = 6; arrondi(ctx, 28, 28, W - 56, H - 56, 44); ctx.stroke();
    ctx.textAlign = 'center'; ctx.fillStyle = '#FFD94D';
    ctx.font = '900 54px system-ui, sans-serif'; ctx.fillText('eMovie: The Game', W / 2, 112);
    var y = 112;
    /* Pas de doublon : le nom du jeu seulement s'il diffère du titre. */
    var jeuBas = d.jeu.toLowerCase(), titreBas = d.titre.toLowerCase();
    if (jeuBas !== 'emovie: the game' && titreBas.indexOf(jeuBas) < 0 && jeuBas.indexOf(titreBas) < 0) {
      ctx.fillStyle = '#D8CFF5'; ctx.font = '700 34px system-ui, sans-serif';
      ctx.fillText(tenir(ctx, d.jeu, W - 200), W / 2, y + 52); y += 52;
    }
    ctx.fillStyle = '#FFF7ED'; ctx.font = '900 60px system-ui, sans-serif';
    y += 78;
    decouper(ctx, '🏆 ' + d.titre, W - 180).forEach(function (l) { ctx.fillText(l, W / 2, y); y += 70; });
    if (d.sousTitre) { ctx.fillStyle = '#D8CFF5'; ctx.font = '600 34px system-ui, sans-serif';
      ctx.fillText(tenir(ctx, d.sousTitre, W - 200), W / 2, y + 4); y += 54; }
    y += 18;
    /* Classement : ligne 1 médaille + nom (gauche) et points (droite),
       ligne 2 détail en petit. Chaque texte est tronqué à sa zone :
       aucun chevauchement possible. */
    var medailles = ['🥇', '🥈', '🥉'];
    var zoneX = 90, zoneW = W - 180;
    d.classement.forEach(function (x, i) {
      var h = x.detail ? 108 : 80;
      ctx.fillStyle = i === 0 ? 'rgba(255,217,77,.22)' : 'rgba(255,255,255,.08)';
      arrondi(ctx, zoneX, y, zoneW, h, 22); ctx.fill();
      ctx.font = '900 40px system-ui, sans-serif';
      var ptsW = x.points ? ctx.measureText(x.points).width + 36 : 0;
      ctx.textAlign = 'left'; ctx.fillStyle = '#FFF7ED';
      ctx.fillText(tenir(ctx, (medailles[i] || (i + 1) + '.') + '  ' + x.nom,
        zoneW - 80 - ptsW), zoneX + 40, y + 52);
      if (x.points) { ctx.textAlign = 'right'; ctx.fillStyle = '#FFD94D';
        ctx.fillText(x.points, zoneX + zoneW - 40, y + 52); }
      if (x.detail) {
        ctx.textAlign = 'left'; ctx.fillStyle = '#D8CFF5';
        ctx.font = '600 30px system-ui, sans-serif';
        ctx.fillText(tenir(ctx, x.detail, zoneW - 110), zoneX + 102, y + 92);
      }
      ctx.textAlign = 'center'; y += h + 16;
    });
    if (d.equipe.length) {
      y += 8;
      if (d.equipeTitre) { ctx.fillStyle = '#FFD94D'; ctx.font = '800 36px system-ui, sans-serif';
        ctx.fillText(tenir(ctx, d.equipeTitre, W - 200), W / 2, y + 36); y += 58; }
      var th = Math.max(300, Math.min(560, H - y - 124)), tw = Math.min(820, W - 200), tx = (W - tw) / 2;
      ctx.save(); arrondi(ctx, tx, y, tw, th, 28); ctx.clip();
      for (var b = 0; b < 8; b++) { ctx.fillStyle = b % 2 ? '#176B32' : '#1D7A3A';
        ctx.fillRect(tx, y + th * b / 8, tw, th / 8 + 1); }
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(tx, y + th / 2); ctx.lineTo(tx + tw, y + th / 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(W / 2, y + th / 2, th * .13, 0, Math.PI * 2); ctx.stroke();
      /* Surfaces : haut = but attaqué, bas = but du gardien. */
      ctx.strokeRect(tx + tw * .28, y, tw * .44, th * .11);
      ctx.strokeRect(tx + tw * .28, y + th * .89, tw * .44, th * .11);
      d.equipe.forEach(function (j) {
        /* y% du DOM : attaque en haut, gardien en bas — on garde tel quel. */
        var px = tx + tw * j.x / 100, py = y + th * (0.03 + 0.86 * j.y / 100);
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 12, 0, Math.PI * 2); ctx.fill();
        var etiquette = j.nom ? nomTerrain(j.nom) : j.code;
        if (!etiquette) return;
        var taille = 27;
        ctx.font = '800 ' + taille + 'px system-ui, sans-serif';
        while (taille > 19 && ctx.measureText(etiquette).width > 172) {
          taille -= 2; ctx.font = '800 ' + taille + 'px system-ui, sans-serif';
        }
        etiquette = tenir(ctx, etiquette, 172);
        var lw = ctx.measureText(etiquette).width + 24;
        var lx = Math.max(tx + 6, Math.min(px - lw / 2, tx + tw - lw - 6));
        /* Étiquette sous le point, sauf près du bas (gardien) : au-dessus. */
        var ly = py + 16;
        if (ly + 40 > y + th - 6) ly = py - 56;
        ctx.fillStyle = 'rgba(4,20,10,.85)'; arrondi(ctx, lx, ly, lw, 40, 10); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(etiquette, lx + lw / 2, ly + 29);
      });
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4;
      arrondi(ctx, tx, y, tw, th, 28); ctx.stroke();
    }
    ctx.fillStyle = '#D8CFF5'; ctx.font = '700 32px system-ui, sans-serif';
    ctx.fillText('Joue avec tes amis 👉 emovie-the-game.github.io/eMovie-The-Game', W / 2, H - 66);
    return canvas;
  }
  /* Texte d'un élément sans ses enfants <small>/<b> (détail et points). */
  function textePropre(el) {
    if (!el) return '';
    var copie = el.cloneNode(true);
    copie.querySelectorAll('small, b').forEach(function (n) { n.remove(); });
    return propre(copie.textContent, 60);
  }
  function extraire(bloc) {
    var racine = bloc.closest('#partie-contenu, .feuille, section, article, main') || document.body;
    var titreEl = bloc.querySelector('h2') || racine.querySelector('h2');
    var etape = racine.querySelector('.partie-etape');
    var classement = [];
    bloc.querySelectorAll('.classement-partie li, .liste-joueurs li').forEach(function (li) {
      var b = li.querySelector('b'), s = li.querySelector('span'), petit = li.querySelector('small');
      classement.push({
        nom: textePropre(s || li).replace(/^\d+\.\s*/, ''),
        detail: petit ? propre(petit.textContent, 70) : '',
        points: b ? propre(b.textContent, 24) : '' });
    });
    /* Équipe : vraies positions du terrain affiché (left/top en %),
       nom complet depuis title, code du poste si place vide. Les <b>
       d'initiales des portraits ne sont jamais lus. */
    var terrain = racine.querySelector('.xi-terrain-zone');
    var equipe = [];
    if (terrain) terrain.querySelectorAll('.xi-joueur, .xi-point').forEach(function (el) {
      var m = /left:\s*([\d.]+)%\s*;\s*top:\s*([\d.]+)%/.exec(el.getAttribute('style') || '');
      var vide = el.classList.contains('xi-point');
      var codeEl = el.querySelector('small');
      equipe.push({
        nom: vide ? '' : propre(el.getAttribute('title') || '', 40),
        code: vide && codeEl ? propre(codeEl.textContent, 6) : '',
        x: m ? parseFloat(m[1]) : 50, y: m ? parseFloat(m[2]) : 50 });
    });
    var titreTerrain = terrain && terrain.querySelector('.xi-terrain-titre');
    return normaliser({
      jeu: etape ? etape.textContent : 'eMovie: The Game',
      titre: titreEl ? titreEl.textContent.replace(/^🏆\s*/, '') : 'Partie terminée !',
      classement: classement, equipe: equipe,
      equipeTitre: titreTerrain ? titreTerrain.textContent : '' });
  }
  function telecharger(blob, nom) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function partager(donnees, bouton) {
    var d = normaliser(donnees);
    var canvas = document.createElement('canvas'); dessiner(canvas, d);
    return new Promise(function (resolve) {
      canvas.toBlob(function (blob) {
        if (!blob) return resolve(false);
        var fichier = null;
        try { fichier = new File([blob], 'emovie-resultat.png', { type: 'image/png' }); } catch (e) {}
        if (fichier && global.navigator && navigator.share && navigator.canShare &&
            navigator.canShare({ files: [fichier] })) {
          navigator.share({ files: [fichier], text: legende(d), title: 'eMovie: The Game' })
            .then(function () { resolve(true); })
            .catch(function (e) {
              if (e && e.name === 'AbortError') return resolve(false);
              telecharger(blob, 'emovie-resultat.png'); resolve(true);
            });
        } else {
          telecharger(blob, 'emovie-resultat.png');
          if (navigator.clipboard && navigator.clipboard.writeText)
            navigator.clipboard.writeText(legende(d)).catch(function () {});
          if (bouton) { var t = bouton.textContent;
            bouton.textContent = '✅ Image téléchargée, légende copiée';
            setTimeout(function () { bouton.textContent = t; }, 2600); }
          resolve(true);
        }
      }, 'image/png');
    });
  }
  function injecter() {
    document.querySelectorAll('.classement-partie, .m3-verdict, .c300-verdict').forEach(function (el) {
      var bloc = el.closest('div, section, article') || el.parentElement;
      if (!bloc || bloc.querySelector(':scope > .btn-partage-resultat') ||
          bloc.dataset.partageResultat === '1') return;
      /* Évite les classements permanents (profil/hall) : seulement en partie/feuille de jeu. */
      if (!bloc.closest('#partie-contenu, #ecran-partie, .feuille')) return;
      bloc.dataset.partageResultat = '1';
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-creer btn-partage-resultat';
      b.textContent = '📸 Partager le résultat en image';
      b.onclick = function () { partager(extraire(bloc), b); };
      el.insertAdjacentElement('afterend', b);
    });
  }
  function init() {
    injecter();
    if (global.MutationObserver) {
      var minuteur = null;
      new MutationObserver(function () {
        clearTimeout(minuteur); minuteur = setTimeout(injecter, 120);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
  var api = { normaliser: normaliser, legende: legende, dessiner: dessiner,
    extraire: extraire, partager: partager, injecter: injecter,
    nomTerrain: nomTerrain, URL_JEU: URL_JEU };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_PARTAGE = api;
})(typeof window !== 'undefined' ? window : globalThis);
