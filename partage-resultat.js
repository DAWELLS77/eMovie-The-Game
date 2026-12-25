'use strict';
/* eMovie — partage des résultats en image (screenshot premium).
   S'accroche aux écrans de verdict existants sans modifier les moteurs :
   bouton injecté sous chaque classement/verdict, image canvas 1080x1350,
   partage natif avec fichier si possible, sinon téléchargement + légende copiée. */
(function (global) {
  var URL_JEU = 'https://dawells77.github.io/eMovie-The-Game/';

  function propre(t, max) {
    t = String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
    return t.length > (max || 90) ? t.slice(0, (max || 90) - 1) + '…' : t;
  }
  function normaliser(d) {
    d = d || {};
    return {
      jeu: propre(d.jeu || 'eMovie: The Game', 60),
      titre: propre(d.titre || 'Partie terminée !', 90),
      sousTitre: propre(d.sousTitre || '', 90),
      classement: (Array.isArray(d.classement) ? d.classement : []).slice(0, 8)
        .map(function (x) {
          if (typeof x === 'string') return { nom: propre(x, 60), detail: '' };
          return { nom: propre(x.nom || x.pseudo || '', 60),
                   detail: propre(x.detail || x.score || '', 40) };
        }).filter(function (x) { return x.nom; }),
      equipe: (Array.isArray(d.equipe) ? d.equipe : []).slice(0, 11)
        .map(function (x) { return propre(x, 34); }).filter(Boolean),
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
  function arrondi(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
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
    ctx.font = '900 54px system-ui, sans-serif'; ctx.fillText('eMovie: The Game', W / 2, 118);
    ctx.fillStyle = '#D8CFF5'; ctx.font = '700 34px system-ui, sans-serif';
    ctx.fillText(d.jeu, W / 2, 172);
    ctx.fillStyle = '#FFF7ED'; ctx.font = '900 62px system-ui, sans-serif';
    var y = 258;
    decouper(ctx, '🏆 ' + d.titre, W - 180).forEach(function (l) { ctx.fillText(l, W / 2, y); y += 72; });
    if (d.sousTitre) { ctx.fillStyle = '#D8CFF5'; ctx.font = '600 34px system-ui, sans-serif';
      ctx.fillText(d.sousTitre, W / 2, y + 8); y += 58; }
    y += 26;
    var medailles = ['🥇', '🥈', '🥉'];
    d.classement.forEach(function (x, i) {
      ctx.fillStyle = i === 0 ? 'rgba(255,217,77,.22)' : 'rgba(255,255,255,.08)';
      arrondi(ctx, 90, y - 46, W - 180, 76, 22); ctx.fill();
      ctx.textAlign = 'left'; ctx.fillStyle = '#FFF7ED'; ctx.font = '800 38px system-ui, sans-serif';
      ctx.fillText((medailles[i] || (i + 1) + '.') + '  ' + x.nom, 130, y + 4);
      if (x.detail) { ctx.textAlign = 'right'; ctx.fillStyle = '#FFD94D';
        ctx.fillText(x.detail, W - 130, y + 4); }
      ctx.textAlign = 'center'; y += 94;
    });
    if (d.equipe.length) {
      y += 18;
      if (d.equipeTitre) { ctx.fillStyle = '#FFD94D'; ctx.font = '800 36px system-ui, sans-serif';
        ctx.fillText(d.equipeTitre, W / 2, y); y += 30; }
      var th = Math.min(430, H - y - 150), tw = Math.min(760, W - 220), tx = (W - tw) / 2;
      ctx.save(); arrondi(ctx, tx, y, tw, th, 28); ctx.clip();
      for (var b = 0; b < 8; b++) { ctx.fillStyle = b % 2 ? '#176B32' : '#1D7A3A';
        ctx.fillRect(tx, y + th * b / 8, tw, th / 8 + 1); }
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(tx, y + th / 2); ctx.lineTo(tx + tw, y + th / 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(W / 2, y + th / 2, th * .14, 0, Math.PI * 2); ctx.stroke();
      var lignes = d.equipe.length > 5 ? [1, 4, 3, 3] : (d.equipe.length === 5 ? [1, 2, 2] : [d.equipe.length]);
      var idx = 0;
      lignes.forEach(function (nb, li) {
        for (var j = 0; j < nb && idx < d.equipe.length; j++, idx++) {
          var px = tx + tw * (j + 1) / (nb + 1), py = y + th * (li + .65) / (lignes.length + .3);
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 13, 0, Math.PI * 2); ctx.fill();
          ctx.font = '800 27px system-ui, sans-serif';
          var nom = d.equipe[idx], lw = ctx.measureText(nom).width + 22;
          ctx.fillStyle = 'rgba(4,20,10,.82)'; arrondi(ctx, px - lw / 2, py + 18, lw, 40, 10); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.fillText(nom, px, py + 47);
        }
      });
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4;
      arrondi(ctx, tx, y, tw, th, 28); ctx.stroke();
    }
    ctx.fillStyle = '#D8CFF5'; ctx.font = '700 32px system-ui, sans-serif';
    ctx.fillText('Joue avec tes amis 👉 dawells77.github.io/eMovie-The-Game', W / 2, H - 72);
    return canvas;
  }
  function extraire(bloc) {
    var racine = bloc.closest('#partie-contenu, .feuille, section, article, main') || document.body;
    var titreEl = bloc.querySelector('h2') || racine.querySelector('h2');
    var etape = racine.querySelector('.partie-etape');
    var classement = [];
    bloc.querySelectorAll('.classement-partie li, .liste-joueurs li').forEach(function (li) {
      var b = li.querySelector('b'), s = li.querySelector('span');
      classement.push({ nom: propre((s ? s.textContent : li.textContent), 60),
        detail: b ? propre(b.textContent, 40) : '' });
    });
    var terrain = racine.querySelector('.xi-terrain-zone');
    var equipe = [];
    if (terrain) terrain.querySelectorAll('.xi-joueur b').forEach(function (b) { equipe.push(b.textContent); });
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
    extraire: extraire, partager: partager, injecter: injecter, URL_JEU: URL_JEU };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.EMOVIE_PARTAGE = api;
})(typeof window !== 'undefined' ? window : globalThis);
