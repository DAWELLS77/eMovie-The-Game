'use strict';
/* Généré par generer-compteurs.mjs depuis catalogue300.js — ne pas éditer.
   Compteurs accueil local/en ligne par univers, sans charger le catalogue. */
(function (global) {
  var compteurs = {"football":{"local":90,"online":82,"masquees":10,"total":100},"anime":{"local":45,"online":39,"masquees":55,"total":100},"cinema":{"local":74,"online":67,"masquees":26,"total":100}};
  global.EMOVIE_COMPTEURS_CATALOGUE = compteurs;
  if (typeof module !== 'undefined' && module.exports) module.exports = compteurs;
  if (typeof document !== 'undefined') {
    Object.keys(compteurs).forEach(function (univers) {
      var local = document.querySelector('[data-compteur-local="' + univers + '"]');
      var online = document.querySelector('[data-compteur-online="' + univers + '"]');
      if (local) local.textContent = compteurs[univers].local;
      if (online) online.textContent = compteurs[univers].online;
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
