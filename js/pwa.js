/* RéviMed — appli installable et hors connexion (service worker sw.js).
   - Enregistre le service worker (seulement en https ou sur localhost, et pas dans un artifact Claude).
   - Bouton « Installer l'appli » (Android / ordinateur : invite du navigateur ; iPhone : mode d'emploi Safari).
   - Bandeau « Hors connexion » et demande de stockage persistant (évite que le téléphone efface la progression). */
const PWA = (() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const HIDE = "revimed.installHidden";
  const inArtifact = typeof window.claude === "object" && window.claude !== null;
  const secure = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const hidden = () => { try { return localStorage.getItem(HIDE) === "1"; } catch (e) { return false; } };
  let promptEvt = null;
  const supported = "serviceWorker" in navigator && secure && !inArtifact;

  function bar(html) {
    const el = $("#installBar"); if (!el) return;
    if (!html) { el.hidden = true; el.innerHTML = ""; return; }
    el.innerHTML = html; el.hidden = false;
  }
  function offer() {
    if (!supported || standalone() || hidden()) return bar(null);
    if (promptEvt) bar(`<span>📲 Installe RéviMed sur ton téléphone ou ton ordinateur (icône sur le bureau, recherche Windows) : il marche même sans connexion.</span>
      <button type="button" class="btn" id="pwaInstall">Installer l'appli</button><button type="button" class="x" id="pwaHide" aria-label="Masquer">✕</button>`);
    else if (ios) bar(`<span>📲 Pour installer RéviMed sur ton iPhone : touche <b>Partager</b> <span aria-hidden="true">⎋</span> dans Safari, puis <b>Sur l'écran d'accueil</b>.</span>
      <button type="button" class="x" id="pwaHide" aria-label="Masquer">✕</button>`);
  }
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.id === "pwaHide") { try { localStorage.setItem(HIDE, "1"); } catch (x) {} bar(null); }
    else if (t.id === "pwaInstall" && promptEvt) {
      const ev = promptEvt; promptEvt = null; bar(null);
      ev.prompt(); try { await ev.userChoice; } catch (x) {}
    }
  });
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); promptEvt = e; offer(); });
  window.addEventListener("appinstalled", () => { promptEvt = null; bar(null); });

  /* Bandeau hors connexion */
  function net() {
    const el = $("#netState"); if (!el) return;
    el.hidden = navigator.onLine;
  }
  window.addEventListener("online", net); window.addEventListener("offline", net);

  if (supported) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch((e) => { try { console.warn("[RéviMed] service worker :", e); } catch (x) {} });
      if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((p) => (p ? true : navigator.storage.persist())).catch(() => {});
      offer(); net();
    });
  }
  return { supported, standalone, get canInstall() { return !!promptEvt; } };
})();
